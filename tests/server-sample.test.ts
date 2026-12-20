import { describe, expect, it } from 'vitest';
import ru from '../messages/ru.json';
import { fillSample, samplePlan, sampleUnfinished } from '@/features/server-workspace/sample';
import { commandSchema } from '@/server/finance/contracts';
import { entryData } from '@/server/finance/journal-contracts';
import { minor } from '@/domain/finance/money';

const texts: unknown = ru.ServerApp.sample;
const label = (path: string, values?: { period: string }) => {
  const text = path
    .split('.')
    .reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], texts);
  return String(text).replace('{period}', values?.period ?? '');
};
const scope = {
  companyId: '11111111-1111-4111-8111-111111111111',
  registrationId: '22222222-2222-4222-8222-222222222222',
  jurisdiction: 'PMR' as const,
};

// Keeps what was sent and answers reads from it, like the server does.
function server(today = '2026-12-20', failAfter = Infinity) {
  const sent: { url: string; key: string; data: Record<string, string> }[] = [];
  const names = (part: string) =>
    sent.flatMap((row, index) =>
      row.url.endsWith(part) ? [{ id: id(index), ...row.data, archived: false }] : [],
    );
  const id = (index: number) => '33333333-3333-4333-8333-' + String(index).padStart(12, '0');
  const fake = {
    sent,
    limit: failAfter,
    api: {
      async get<T>(url: string) {
        const body = url.includes('/overview')
          ? { today, accounts: names('/accounts') }
          : url.includes('/lookups')
            ? { categories: names('/categories'), counterparties: names('/counterparties') }
            : { items: names('/transactions'), nextCursor: null };
        return body as T;
      },
      send: async (url: string, payload: object, key: string) => {
        if (sent.length >= fake.limit) throw new Error('stopped');
        sent.push({ url, key, data: (payload as { data: Record<string, string> }).data });
        return { id: id(sent.length - 1) };
      },
    },
  };
  return fake;
}

describe('demo data for the server workspace', () => {
  it('sends only commands the server contracts accept, marked and in one currency', async () => {
    const fake = server();
    await fillSample(scope, label, fake.api);
    expect(new Set(fake.sent.map((row) => row.key)).size).toBe(fake.sent.length);
    for (const { url, key, data } of fake.sent) {
      const resource = url.split('/').at(-1)!;
      const parsed =
        resource === 'transactions'
          ? entryData.safeParse(data)
          : commandSchema.safeParse({ ...scope, key, resource, action: 'create', data });
      expect(parsed.success, resource).toBe(true);
      expect(data.name ?? data.description).toContain('ДЕМО');
      if (resource === 'accounts') expect(data.currency).toBe('PRB');
    }
  });

  it('adds nothing on a second run and finishes a stopped one without duplicates', async () => {
    const fake = server('2026-12-20', 15);
    await expect(fillSample(scope, label, fake.api)).rejects.toThrow('stopped');
    fake.limit = Infinity;
    await fillSample(scope, label, fake.api);
    const complete = fake.sent.length;
    await fillSample(scope, label, fake.api);
    expect(fake.sent.length).toBe(complete);
    const titles = fake.sent.map((row) => row.url + (row.data.name ?? row.data.description));
    expect(new Set(titles).size).toBe(complete);
    expect(complete).toBe(2 + 5 + 5 + samplePlan('2026-12-20', label).entries.length);
  });

  it('uses the same key for the same record and another one in another registration', async () => {
    const first = server();
    await fillSample(scope, label, first.api);
    const again = server();
    await fillSample(scope, label, again.api);
    const other = server();
    await fillSample(
      { ...scope, registrationId: '44444444-4444-4444-8444-444444444444' },
      label,
      other.api,
    );
    expect(again.sent.map((row) => row.key)).toEqual(first.sent.map((row) => row.key));
    expect(other.sent[0].key).not.toBe(first.sent[0].key);
  });

  it('keeps dates inside the opened period and balances above zero', () => {
    for (const today of ['2026-12-01', '2027-01-31', '2028-02-29']) {
      const plan = samplePlan(today, label);
      let bank = minor('25000.00');
      let cash = minor('4000.00');
      for (const row of [...plan.entries].sort((a, b) => a.date.localeCompare(b.date))) {
        expect(row.date >= plan.openingDate && row.date <= today).toBe(true);
        if (row.status !== 'posted') continue;
        const change = minor(row.amount) * (row.type === 'income' ? 1n : -1n);
        if (row.account === 'bank') bank += change;
        else cash += change;
        expect(bank > 0n && cash > 0n).toBe(true);
      }
    }
  });

  it('offers to finish only a set that was started', () => {
    const overview = (name: string) => ({ today: '2026-12-20', accounts: [{ name }] }) as never;
    const empty = { items: [], nextCursor: null };
    expect(sampleUnfinished(overview('ДЕМО · Касса'), empty, label)).toBe(true);
    expect(sampleUnfinished(overview('Моя касса'), empty, label)).toBe(false);
  });
});

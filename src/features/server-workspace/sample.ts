import { addDays, firstOfMonth } from '@/domain/finance/calendar';
import type { Entry, JournalPage, Lookups, Overview } from '@/server/finance/journal-contracts';
import { body, financeAction, financeUrl, type Scope } from './types';

// Test records a person asks for. They go through the same commands, permissions, audit and
// rules as typed input, carry a visible mark and stay inside the selected registration.
export type SampleApi = {
  get: <T>(url: string) => Promise<T>;
  send: (url: string, payload: object, key: string) => Promise<{ id: string }>;
};
type Category = (typeof categories)[number]['key'];
export type SampleKey =
  | 'note'
  | `accounts.${(typeof accounts)[number]['key']}`
  | `categories.${Category}`
  | `parties.${(typeof parties)[number]['key']}`
  | `entries.${Category | 'pending'}`;
export type SampleLabel = (key: SampleKey, values?: { period: string }) => string;

const accounts = [
  { key: 'bank', type: 'bank', opening: '25000.00' },
  { key: 'cash', type: 'cash', opening: '4000.00' },
] as const;
const categories = [
  { key: 'sales', direction: 'income' },
  { key: 'services', direction: 'income' },
  { key: 'rent', direction: 'expense' },
  { key: 'goods', direction: 'expense' },
  { key: 'transport', direction: 'expense' },
] as const;
const parties = [
  { key: 'buyer', role: 'customer' },
  { key: 'client', role: 'customer' },
  { key: 'landlord', role: 'supplier' },
  { key: 'supplier', role: 'supplier' },
  { key: 'carrier', role: 'supplier' },
] as const;
// Amounts are listed from three months ago to the current month.
const monthly = [
  ['sales', 'bank', 'buyer', 3, ['11800.00', '12500.00', '13900.00', '9400.00']],
  ['rent', 'bank', 'landlord', 5, ['4500.00', '4500.00', '4500.00', '4500.00']],
  ['services', 'cash', 'client', 9, ['5200.00', '6800.00', '6100.00', '3700.00']],
  ['goods', 'bank', 'supplier', 12, ['5150.50', '5200.00', '6340.25', '2980.00']],
  ['transport', 'cash', 'carrier', 17, ['820.00', '900.00', '760.40', '410.00']],
] as const;

export function samplePlan(today: string, label: SampleLabel) {
  const entry = (
    key: Category,
    account: (typeof accounts)[number]['key'],
    party: (typeof parties)[number]['key'],
    date: string,
    amount: string,
    status: 'posted' | 'pending',
  ) => ({
    id: status + '.' + key + '.' + date.slice(0, 7),
    account,
    category: key,
    party,
    date,
    amount,
    status,
    type: categories.find((row) => row.key === key)!.direction,
    description: label(status === 'pending' ? 'entries.pending' : `entries.${key}`, {
      period: date.slice(5, 7) + '.' + date.slice(0, 4),
    }),
  });
  const entries = [3, 2, 1, 0].flatMap((back, index) =>
    monthly.map(([key, account, party, day, amounts]) => {
      const date = addDays(firstOfMonth(today, -back), day - 1);
      return entry(key, account, party, date > today ? today : date, amounts[index], 'posted');
    }),
  );
  entries.push(entry('services', 'bank', 'client', today, '2400.00', 'pending'));
  return { openingDate: firstOfMonth(today, -3), entries };
}

// True while the set was started in this registration and not finished.
export function sampleUnfinished(
  overview: Overview,
  journal: JournalPage,
  label: SampleLabel,
): boolean {
  const names = accounts.map((row) => label(`accounts.${row.key}`));
  if (journal.nextCursor || !overview.accounts.some((row) => names.includes(row.name)))
    return false;
  const present = new Set(journal.items.map((row) => row.description));
  return samplePlan(overview.today, label).entries.some((row) => !present.has(row.description));
}

// The same registration and record always give the same key, so a repeated or parallel press
// is answered from the first command's receipt instead of creating a second record.
async function commandKey(registrationId: string, id: string) {
  const bytes = new Uint8Array(
    await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode('sample.v1:' + registrationId + ':' + id),
    ),
  ).slice(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function fillSample(scope: Scope, label: SampleLabel, api: SampleApi) {
  const overview = await api.get<Overview>(financeUrl(scope, 'overview'));
  const lookups = await api.get<Lookups>(financeUrl(scope, 'lookups'));
  const journal: Entry[] = [];
  let cursor: string | null = null;
  do {
    const page: JournalPage = await api.get<JournalPage>(
      financeUrl(
        scope,
        'transactions?limit=100' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''),
      ),
    );
    journal.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);

  const { openingDate, entries } = samplePlan(overview.today, label);
  const create = async (path: string, id: string, data: object) =>
    (
      await api.send(
        financeAction(scope, path),
        { ...body(scope), data },
        await commandKey(scope.registrationId, id),
      )
    ).id;
  const note = label('note');

  const accountIds = new Map<string, { id: string; from: string; archived: boolean }>();
  for (const { key, type, opening } of accounts) {
    const name = label(`accounts.${key}`);
    const found = overview.accounts.find((row) => row.name === name);
    accountIds.set(
      key,
      found
        ? { id: found.id, from: found.openingDate, archived: found.archived }
        : {
            id: await create('accounts', 'account.' + key, {
              name,
              type,
              currency: scope.jurisdiction === 'PMR' ? 'PRB' : 'MDL',
              bank: '',
              maskedNumber: '',
              note,
              openingDate,
              openingAmount: opening,
              source: 'sample',
            }),
            from: openingDate,
            archived: false,
          },
    );
  }
  const categoryIds = new Map<string, string | undefined>();
  for (const { key, direction } of categories) {
    const name = label(`categories.${key}`);
    const found = lookups.categories.find(
      (row) => row.name === name && row.direction === direction,
    );
    categoryIds.set(
      key,
      found
        ? found.archived
          ? undefined
          : found.id
        : await create('categories', 'category.' + key, { name, direction }),
    );
  }
  const partyIds = new Map<string, string | undefined>();
  for (const { key, role } of parties) {
    const name = label(`parties.${key}`);
    const found = lookups.counterparties.find((row) => row.name === name);
    partyIds.set(
      key,
      found
        ? found.archived
          ? undefined
          : found.id
        : await create('counterparties', 'party.' + key, {
            name,
            role,
            type: 'organization',
            registration: '',
            taxId: '',
            address: '',
            email: '',
            phone: '',
            contact: '',
            bankDetails: '',
            note,
            allowDuplicate: false,
          }),
    );
  }
  const present = new Set(journal.map((row) => row.description));
  for (const row of entries) {
    const account = accountIds.get(row.account)!;
    if (present.has(row.description) || account.archived) continue;
    await create('transactions', 'entry.' + row.id, {
      type: row.type,
      accountId: account.id,
      date: row.date < account.from ? account.from : row.date,
      amount: row.amount,
      description: row.description,
      comment: note,
      categoryId: categoryIds.get(row.category),
      counterpartyId: partyIds.get(row.party),
      status: row.status,
    });
  }
}

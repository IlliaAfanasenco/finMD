import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import en from '../messages/en.json';
import ro from '../messages/ro.json';
import ru from '../messages/ru.json';
import { defaultOpeningDate, holdsMoney } from '@/features/server-workspace/accounts';
import { financeUrl } from '@/features/server-workspace/types';

function files(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((item) =>
    item.isDirectory() ? files(join(folder, item.name)) : [join(folder, item.name)],
  );
}

describe('server workspace', () => {
  it('never imports demo stores, demo data or browser storage', () => {
    const sources = [
      ...files('src/features/server-workspace'),
      ...files('src/app/[locale]/(server)'),
    ];
    expect(sources.length).toBeGreaterThan(8);
    const forbidden =
      /demo-store|use-finance'|finance-store|finance-data|workspace-records|access-session|company-context|features\/documents|mock-repository|localStorage|sessionStorage|indexedDB/;
    for (const file of sources) expect(readFileSync(file, 'utf8'), file).not.toMatch(forbidden);
  });

  it('starts a new account early enough to record yesterday', () => {
    expect(defaultOpeningDate('2026-12-20')).toBe('2026-12-01');
    expect(defaultOpeningDate('2026-12-01')).toBe('2026-11-01');
    expect(defaultOpeningDate('2027-01-01')).toBe('2026-12-01');
  });

  it('warns before archiving any non-zero balance', () => {
    expect(['0.01', '-5.00', '1000.50'].map(holdsMoney)).toEqual([true, true, true]);
    expect(holdsMoney('0.00')).toBe(false);
  });

  it('keeps the selected registration in every finance address', () => {
    const scope = { companyId: 'c', registrationId: 'r', jurisdiction: 'PMR' as const };
    expect(financeUrl(scope, 'transactions?limit=5')).toBe(
      '/api/companies/c/finance/transactions?registrationId=r&jurisdiction=PMR&limit=5',
    );
  });

  it('localizes the same keys in every language', () => {
    const keys = (value: unknown, path = ''): string[] =>
      value && typeof value === 'object'
        ? Object.entries(value).flatMap(([key, item]) => keys(item, path + '.' + key))
        : [path];
    for (const messages of [ro, ru]) expect(keys(messages.ServerApp)).toEqual(keys(en.ServerApp));
  });
});

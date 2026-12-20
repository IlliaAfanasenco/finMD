import { describe, it, expect } from 'vitest';
import { account, querySchema, commandSchema } from '@/server/finance/contracts';
import { randomUUID } from 'node:crypto';

describe('finance directory contracts', () => {
  const data = {
    name: 'Cash',
    currency: 'PRB',
    type: 'cash',
    bank: '',
    maskedNumber: '** 1234',
    note: '',
    openingDate: '2024-02-29',
    source: 'manual',
    openingAmount: '+0001.1',
  };
  const scope = {
    companyId: randomUUID(),
    registrationId: randomUUID(),
    jurisdiction: 'PMR',
    resource: 'accounts',
  };
  it('canonicalizes exact amounts and rejects unsafe shapes', () => {
    expect(account.parse(data).openingAmount).toBe('1.10');
    expect(account.parse({ ...data, openingAmount: '-0' }).openingAmount).toBe('0.00');
    for (const openingAmount of [1, 'NaN', 'Infinity', '1e3', '1.001', '1000000000000000', ''])
      expect(account.safeParse({ ...data, openingAmount }).success).toBe(false);
    for (const patch of [
      { maskedNumber: '12345' },
      { openingDate: '2025-02-29' },
      { archived: true },
      { mode: 'Lite' },
    ])
      expect(account.safeParse({ ...data, ...patch }).success).toBe(false);
  });
  it('limits pages and requires a version and explicit scope for edits', () => {
    expect(querySchema.parse(scope)).toMatchObject({ limit: 50 });
    for (const limit of ['0', '101', '1.2', '1e2'])
      expect(querySchema.safeParse({ ...scope, limit }).success).toBe(false);
    const cmd = { ...scope, key: randomUUID(), action: 'update', id: randomUUID(), data };
    expect(commandSchema.safeParse(cmd).success).toBe(false);
    expect(commandSchema.safeParse({ ...cmd, expectedVersion: 1 }).success).toBe(true);
    expect(
      commandSchema.safeParse({ ...cmd, expectedVersion: 1, registrationId: undefined }).success,
    ).toBe(false);
  });
});

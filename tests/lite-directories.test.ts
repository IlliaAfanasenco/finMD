import { describe, expect, it } from 'vitest';
import en from '../messages/en.json';
import ro from '../messages/ro.json';
import ru from '../messages/ru.json';
import {
  emptyFinance,
  type Counterparty,
  type FinanceState,
  type Invoice,
} from '@/domain/finance/model';
import { maskNumber, readBalance } from '@/features/lite-accounts/lite-accounts';
import { calendarEvents, monthDays } from '@/features/lite-calendar/lite-calendar';
import { liteParties } from '@/features/lite-parties/lite-parties';

const today = '2026-12-20';
const party = (id: string, fields: Partial<Counterparty> = {}): Counterparty => ({
  id,
  companyId: 'c',
  name: id,
  role: 'both',
  type: 'organization',
  jurisdiction: 'pmr',
  registration: '',
  taxId: '',
  address: '',
  email: '',
  phone: '',
  contact: '',
  bankDetails: '',
  note: '',
  documentIds: [],
  archived: false,
  ...fields,
});
const bill = (id: string, fields: Partial<Invoice> = {}): Invoice => ({
  id,
  companyId: 'c',
  registrationId: 'pmr',
  currency: 'PRB',
  number: id,
  date: '2026-12-01',
  due: '2026-12-25',
  direction: 'incoming',
  state: 'issued',
  partyId: 'supplier',
  items: [{ description: 'x', quantity: '1', price: '100.00' }],
  note: '',
  documentIds: [],
  ...fields,
});
const state: FinanceState = {
  ...emptyFinance,
  parties: [
    party('aaa'),
    party('supplier', { phone: '+373 600 00 000' }),
    party('customer'),
    party('old', { archived: true }),
    party('elsewhere', { registrationId: 'moldova' }),
  ],
  invoices: [
    bill('one'),
    bill('two', { due: '2026-12-10' }),
    bill('sale', { direction: 'outgoing', partyId: 'customer', due: '2027-01-05' }),
    bill('draft', { state: 'draft' }),
    bill('lei', { registrationId: 'moldova', currency: 'MDL' }),
  ],
};

describe('Lite counterparties', () => {
  it('adds debts per registration and lists people with debts first, archived last', () => {
    const rows = liteParties(state, 'pmr', today, '');
    expect(rows.map((row) => row.party.id)).toEqual(['customer', 'supplier', 'aaa', 'old']);
    expect(rows.map((row) => [row.weOwe, row.owesUs])).toEqual([
      [0n, 10000n],
      [20000n, 0n],
      [0n, 0n],
      [0n, 0n],
    ]);
    expect(liteParties(state, 'pmr', today, '600 00').map((row) => row.party.id)).toEqual([
      'supplier',
    ]);
  });
});

describe('Lite calendar', () => {
  it('shows only dates that exist in the data of one registration', () => {
    const events = calendarEvents(
      state,
      'pmr',
      today,
      [{ id: 'task', title: 'Call', date: '2026-12-22' }],
      [{ id: 'note', title: 'Check', date: '2026-12-23' }],
    );
    expect(events.map(({ id, type, date }) => [id, type, date])).toEqual([
      ['two', 'pay', '2026-12-10'],
      ['task', 'task', '2026-12-22'],
      ['note', 'reminder', '2026-12-23'],
      ['one', 'pay', '2026-12-25'],
      ['sale', 'receive', '2027-01-05'],
    ]);
    expect(calendarEvents(emptyFinance, 'pmr', today, [], [])).toEqual([]);
  });

  it('builds whole Monday-first weeks around a month', () => {
    const days = monthDays('2026-12');
    expect([days[0], days.at(-1), days.length]).toEqual(['2026-11-30', '2027-01-03', 35]);
    expect(monthDays('2027-02')).toHaveLength(28);
  });
});

describe('Lite account input', () => {
  it('accepts zero and negative balances and rejects ambiguous text', () => {
    expect([readBalance(''), readBalance('1 250,50'), readBalance('-5')]).toEqual([
      '0',
      '1250.50',
      '-5',
    ]);
    expect(readBalance('1.250,50')).toBeUndefined();
  });

  it('keeps only masked account numbers', () => {
    expect([maskNumber(''), maskNumber('1234'), maskNumber('••1234')]).toEqual([
      '',
      '••1234',
      '••1234',
    ]);
    for (const full of ['12345', '2251 0000 1234 5678', 'MD24AG000000'])
      expect(maskNumber(full), full).toBeUndefined();
  });

  it('localizes the same keys in every language', () => {
    const keys = (value: unknown, path = ''): string[] =>
      value && typeof value === 'object'
        ? Object.entries(value).flatMap(([key, item]) => keys(item, path + '.' + key))
        : [path];
    for (const messages of [ro, ru]) {
      expect(keys(messages.LiteAccounts)).toEqual(keys(en.LiteAccounts));
      expect(keys(messages.LiteParties)).toEqual(keys(en.LiteParties));
      expect(keys(messages.LiteCalendar)).toEqual(keys(en.LiteCalendar));
    }
  });
});

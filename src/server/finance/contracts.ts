import { z } from 'zod';
import { accountSchema, categorySchema, partySchema, moneyInput } from '@/domain/finance/model';
import { minor, fromMinor } from '@/domain/finance/money';

const uuid = z.uuid().toLowerCase();
const scope = { companyId: uuid, registrationId: uuid, jurisdiction: z.enum(['PMR', 'MOLDOVA']) };
const resource = z.enum(['accounts', 'categories', 'counterparties']);
const identity = { id: true, companyId: true, archived: true } as const;
export const account = accountSchema
  .omit({ ...identity, registrationId: true })
  .extend({
    maskedNumber: accountSchema.shape.maskedNumber.max(200),
    openingDate: accountSchema.shape.openingDate.refine((date) => !date.startsWith('0000')),
    openingAmount: moneyInput.transform((value) => fromMinor(minor(value))),
    source: z.string().trim().min(1).max(200),
  })
  .strict();
export const party = partySchema
  .omit({ ...identity, registrationId: true, jurisdiction: true, documentIds: true })
  .extend({
    email: partySchema.shape.email.pipe(z.string().max(254)),
    bankDetails: partySchema.shape.bankDetails.max(200),
    allowDuplicate: z.boolean().default(false),
  })
  .strict();
export const category = categorySchema.omit(identity).strict();
const version = z.int().positive().max(2147483646);
const write = { ...scope, key: uuid };
const edit = { id: uuid, expectedVersion: version };

function mutations<T extends z.ZodRawShape>(fields: T) {
  return [
    z.strictObject({ ...write, ...fields, action: z.literal('create') }),
    z.strictObject({ ...write, ...fields, action: z.literal('update'), ...edit }),
  ] as const;
}
export const commandSchema = z.union([
  z.strictObject({ ...write, action: z.literal('archive'), resource, ...edit }),
  ...mutations({ resource: z.literal('accounts'), data: account }),
  ...mutations({ resource: z.literal('categories'), data: category }),
  ...mutations({ resource: z.literal('counterparties'), data: party }),
]);
export const querySchema = z.union([
  z.strictObject({ ...scope, resource, id: uuid }),
  z.strictObject({
    ...scope,
    resource,
    limit: z
      .string()
      .regex(/^[1-9]\d{0,2}$/)
      .transform(Number)
      .pipe(z.int().max(100))
      .default(50),
    cursor: z.string().max(2048).optional(),
    archived: z.enum(['true', 'false']).default('false'),
  }),
]);
export type Command = z.infer<typeof commandSchema>;
export type Query = z.infer<typeof querySchema>;
export type Scope = Pick<Query, 'companyId' | 'registrationId' | 'jurisdiction' | 'resource'>;
export type Summary = { id: string; name: string; version: number; archived: boolean };
export type Opening = Pick<z.infer<typeof account>, 'openingDate' | 'openingAmount' | 'source'>;
export type Card = Summary &
  (
    | z.infer<typeof account>
    | z.infer<typeof category>
    | Omit<z.infer<typeof party>, 'allowDuplicate'>
  );
export type Position = Pick<Summary, 'id' | 'name'>;
export type Result = { id: string; version: number; correlationId: string };
export type Receipt = Result & {
  requestHash: string;
  registrationId: string;
  requiresConfirm: boolean;
};
export interface FinanceReadRepository {
  card(id: string): Promise<Card | null>;
  page(archived: boolean, take: number, after?: Position): Promise<Summary[]>;
}
export interface FinanceRepository extends FinanceReadRepository {
  receipt(): Promise<Receipt | null>;
  duplicate(name: string, taxId: string, except?: string): Promise<boolean>;
  // Whether money entries depend on the record.
  used(id: string): Promise<boolean>;
  save(id: string, opening?: Opening): Promise<void>;
  record(receipt: Receipt, before?: Opening, after?: Opening): Promise<void>;
}
export interface FinanceUnitOfWork {
  read<T>(
    secret: string,
    query: Query,
    run: (repo: FinanceReadRepository) => Promise<T>,
  ): Promise<T>;
  write(
    secret: string,
    command: Command,
    run: (
      repo: FinanceRepository,
      access: {
        confirm(): void;
        currency: string;
        activeFrom: string | null;
        activeUntil: string | null;
      },
    ) => Promise<Result>,
  ): Promise<Result>;
}
export class FinanceFailure extends Error {
  constructor(
    readonly status: 400 | 404 | 409 | 422,
    readonly code:
      | 'invalid'
      | 'denied'
      | 'conflict'
      | 'duplicate'
      | 'opening'
      | 'currency'
      | 'locked'
      | 'future'
      | 'insufficient'
      | 'overpaid'
      | 'period',
  ) {
    super(code);
  }
}

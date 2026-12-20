import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import {
  commandSchema,
  querySchema,
  FinanceFailure,
  type Query,
  type FinanceUnitOfWork,
  type Opening,
  type Position,
} from './contracts';

function invalidText(value: unknown): boolean {
  if (typeof value === 'string') return value.includes('\0') || !value.isWellFormed();
  return !!value && typeof value === 'object' && Object.values(value).some(invalidText);
}

function parse<T>(schema: z.ZodType<T>, input: unknown) {
  const result = schema.safeParse(input);
  if (!result.success || invalidText(result.data)) throw new FinanceFailure(400, 'invalid');
  return result.data;
}

type List = Extract<Query, { limit: number }>;
function pagination(key: string, q: List) {
  const sign = (payload: string) =>
    createHmac('sha256', key)
      .update(
        JSON.stringify([
          'finance.v1',
          q.companyId,
          q.registrationId,
          q.jurisdiction,
          q.resource,
          q.archived,
          'name,id',
          payload,
        ]),
      )
      .digest('base64url');
  function decode(cursor: string) {
    const [payload, mac, ...rest] = cursor.split('.');
    const expected = Buffer.from(sign(payload));
    if (
      rest.length ||
      !mac ||
      Buffer.byteLength(mac) !== expected.length ||
      !timingSafeEqual(expected, Buffer.from(mac))
    )
      throw new FinanceFailure(400, 'invalid');
    return parse(
      z.strictObject({ id: z.uuid(), name: z.string().max(200) }),
      JSON.parse(Buffer.from(payload, 'base64url').toString()),
    );
  }
  return {
    after: q.cursor === undefined ? undefined : decode(q.cursor),
    encode({ id, name }: Position) {
      const payload = Buffer.from(JSON.stringify({ id, name })).toString('base64url');
      return payload + '.' + sign(payload);
    },
  };
}

export function createFinanceQueryService(unit: FinanceUnitOfWork, key: string) {
  return async (secret: string, input: unknown) => {
    const q = parse(querySchema, input);
    return unit.read(secret, q, async (repo) => {
      if ('id' in q) {
        const card = await repo.card(q.id);
        if (!card) throw new FinanceFailure(404, 'denied');
        return card;
      }
      const cursor = pagination(key, q);
      const rows = await repo.page(q.archived === 'true', q.limit + 1, cursor.after);
      return {
        items: rows.slice(0, q.limit),
        nextCursor: rows.length > q.limit ? cursor.encode(rows[q.limit - 1]) : null,
      };
    });
  };
}

export function createFinanceCommandService(unit: FinanceUnitOfWork) {
  return async (secret: string, input: unknown) => {
    const cmd = parse(commandSchema, input);
    const requestHash = createHash('sha256').update(JSON.stringify(cmd)).digest('hex');
    return unit.write(secret, cmd, async (repo, access) => {
      const current = cmd.action === 'create' ? null : await repo.card(cmd.id);
      if (cmd.action !== 'create' && !current) throw new FinanceFailure(404, 'denied');
      const prior = await repo.receipt();
      if (prior) {
        if (prior.registrationId !== cmd.registrationId || prior.requestHash !== requestHash)
          throw new FinanceFailure(409, 'conflict');
        if (prior.requiresConfirm) access.confirm();
        if (!(await repo.card(prior.id))) throw new FinanceFailure(404, 'denied');
        return { id: prior.id, version: prior.version, correlationId: prior.correlationId };
      }
      if (
        cmd.action !== 'create' &&
        (current?.archived || current?.version !== cmd.expectedVersion)
      )
        throw new FinanceFailure(409, 'conflict');
      let before: Opening | undefined, after: Opening | undefined;
      let requiresConfirm = false;
      if (cmd.action !== 'archive' && cmd.resource === 'accounts') {
        const { openingDate, openingAmount, source, currency } = cmd.data;
        if (currency !== access.currency) throw new FinanceFailure(422, 'currency');
        if (
          (access.activeFrom && openingDate < access.activeFrom) ||
          (access.activeUntil && openingDate >= access.activeUntil)
        )
          throw new FinanceFailure(422, 'opening');
        if (current && 'openingDate' in current)
          before = {
            openingDate: current.openingDate,
            openingAmount: current.openingAmount,
            source: current.source,
          };
        if (
          !before ||
          before.openingDate !== openingDate ||
          before.openingAmount !== openingAmount ||
          before.source !== source
        ) {
          after = { openingDate, openingAmount, source };
          requiresConfirm = !!before || openingAmount !== '0.00';
          if (current && before && (await repo.used(current.id)))
            throw new FinanceFailure(422, 'locked');
          if (requiresConfirm) access.confirm();
        }
      }
      if (
        cmd.action !== 'archive' &&
        cmd.resource === 'categories' &&
        current &&
        'direction' in current &&
        current.direction !== cmd.data.direction &&
        (await repo.used(current.id))
      )
        throw new FinanceFailure(422, 'locked');
      if (
        cmd.action !== 'archive' &&
        cmd.resource === 'counterparties' &&
        !cmd.data.allowDuplicate &&
        (await repo.duplicate(cmd.data.name, cmd.data.taxId, current?.id))
      )
        throw new FinanceFailure(422, 'duplicate');
      const result = {
        id: current?.id ?? randomUUID(),
        version: (current?.version ?? 0) + 1,
        correlationId: randomUUID(),
      };
      await repo.save(result.id, after);
      await repo.record(
        { ...result, requestHash, registrationId: cmd.registrationId, requiresConfirm },
        after ? before : undefined,
        after,
      );
      return result;
    });
  };
}

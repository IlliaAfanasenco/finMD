import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { describe, it, expect } from 'vitest';
import type { PrismaClient } from '../../prisma/generated/client';
import { createFinanceUnit } from '@/server/database/finance-unit';
import { createFinanceCommandService, createFinanceQueryService } from '@/server/finance/service';
import { financeRequest } from '@/server/finance/http';
import { createAccessRepository } from '@/server/database/access-repository';
import { createAuthorizationService } from '@/server/access/service';
import { accessFixture } from './access-fixture';

export function financeCases(db: PrismaClient) {
  const unit = createFinanceUnit(db);
  const write = createFinanceCommandService(unit);
  const read = createFinanceQueryService(unit, randomUUID());
  const { fixture } = accessFixture(db);
  async function setup() {
    const f = await fixture();
    const pmr = await f.registration('PMR');
    const md = await f.registration('MOLDOVA');
    const scope = {
      companyId: f.companyId,
      registrationId: pmr.id,
      jurisdiction: 'PMR',
      resource: 'accounts',
    };
    const data = {
      name: 'Cash',
      type: 'cash',
      currency: 'PRB',
      bank: '',
      maskedNumber: '',
      note: '',
      openingAmount: '-999999999999999.99',
      openingDate: '2025-01-01',
      source: 'manual',
    };
    const cmd = { ...scope, action: 'create', key: randomUUID(), data };
    return { f, pmr, md, scope, data, cmd, secret: f.owner.secret };
  }
  describe('Finance directories', () => {
    it('stores exact openings, replays once, checks CAS, archives and audits the transition', async () => {
      const { scope, cmd, data, secret } = await setup();
      const [a, b] = await Promise.all([write(secret, cmd), write(secret, cmd)]);
      expect(a).toEqual(b);
      expect(await read(secret, { ...scope, id: a.id })).toMatchObject(data);
      await expect(
        write(secret, { ...cmd, data: { ...data, name: 'changed' } }),
      ).rejects.toMatchObject({ status: 409 });
      const update = {
        ...cmd,
        key: randomUUID(),
        action: 'update',
        id: a.id,
        expectedVersion: 1,
        data: { ...data, openingAmount: '+000.0' },
      };
      const result = await write(secret, update);
      expect(await write(secret, { ...update, data: { ...data, openingAmount: '0.00' } })).toEqual(
        result,
      );
      await expect(write(secret, { ...update, key: randomUUID() })).rejects.toMatchObject({
        status: 409,
      });
      expect(
        await db.auditEvent.findFirst({ where: { correlationId: result.correlationId } }),
      ).toMatchObject({
        changes: {
          before: { openingAmount: data.openingAmount },
          after: { openingAmount: '0.00' },
        },
      });
      await write(secret, {
        ...scope,
        id: a.id,
        key: randomUUID(),
        action: 'archive',
        expectedVersion: 2,
      });
      expect(await read(secret, scope)).toEqual({ items: [], nextCursor: null });
      expect(await read(secret, { ...scope, id: a.id })).toMatchObject({
        archived: true,
        version: 3,
        openingAmount: '0.00',
      });
      await expect(
        write(secret, { ...update, key: randomUUID(), expectedVersion: 3 }),
      ).rejects.toMatchObject({ status: 409 });
    });
    it('respects registration dates and reloads confirmation rights on replay', async () => {
      const { f, md, cmd, scope, data } = await setup();
      const member = await f.join();
      await f.grant(member.membershipId, await f.role(['finance.read', 'finance.create']), md.id);
      const confirm = await f.grant(member.membershipId, await f.role(['finance.confirm']), md.id);
      await db.companyRegistration.update({
        where: { id: md.id },
        data: { activeFrom: new Date('2025-01-02') },
      });
      const other = { ...scope, jurisdiction: 'MOLDOVA', registrationId: md.id };
      const mdl = { ...data, currency: 'MDL', openingAmount: '999999999999999.99' };
      await expect(write(member.secret, { ...cmd, ...other, data: mdl })).rejects.toMatchObject({
        code: 'opening',
      });
      const valid = { ...cmd, ...other, data: { ...mdl, openingDate: '2025-01-02' } };
      const result = await write(member.secret, valid);
      expect(await read(member.secret, { ...other, id: result.id })).toMatchObject(valid.data);
      await f.issue({
        operation: 'assignment.revoke',
        membershipId: member.membershipId,
        assignmentId: confirm.targetId,
      });
      await expect(write(member.secret, valid)).rejects.toMatchObject({ status: 403 });
    });
    it('isolates assignments, registration audit, foreign keys and confirmation rights', async () => {
      const { f, md, pmr, cmd, data, scope, secret } = await setup();
      const member = await f.join();
      await f.grant(
        member.membershipId,
        await f.role(['finance.read', 'finance.create', 'finance.update']),
        pmr.id,
      );
      await expect(write(member.secret, cmd)).rejects.toMatchObject({ status: 403 });
      const a = await write(member.secret, { ...cmd, data: { ...data, openingAmount: '0' } });
      await expect(
        write(member.secret, {
          ...cmd,
          action: 'update',
          id: a.id,
          expectedVersion: 1,
          data: { ...data, openingAmount: '0', openingDate: '2025-01-02' },
        }),
      ).rejects.toMatchObject({ status: 403 });
      const other = { ...scope, registrationId: md.id, jurisdiction: 'MOLDOVA' };
      await expect(read(member.secret, other)).rejects.toMatchObject({ status: 404 });
      await expect(read(secret, { ...other, id: a.id })).rejects.toMatchObject({ status: 404 });
      await expect(write(secret, { ...cmd, ...other })).rejects.toMatchObject({ status: 422 });
      await expect(read(secret, { ...scope, jurisdiction: 'MOLDOVA' })).rejects.toMatchObject({
        status: 404,
      });
      const foreign = await fixture();
      await expect(
        db.transactionCategory.create({
          data: {
            companyId: foreign.companyId,
            registrationId: pmr.id,
            jurisdiction: 'PMR',
            name: 'X',
            direction: 'income',
          },
        }),
      ).rejects.toMatchObject({ code: 'P2003' });
      await expect(
        db.$transaction(async (tx) => {
          await tx.financialAccount.create({
            data: {
              companyId: f.companyId,
              registrationId: pmr.id,
              jurisdiction: 'PMR',
              name: 'No opening',
              type: 'cash',
              bank: '',
              maskedNumber: '',
              note: '',
              currency: 'PRB',
            },
          });
        }),
      ).rejects.toThrow();
      const auditor = await f.join();
      await f.grant(auditor.membershipId, await f.role(['audit.read']), pmr.id);
      const audit = createAuthorizationService(createAccessRepository(db));
      const query = {
        operation: 'registration.audit',
        companyId: f.companyId,
        registrationId: pmr.id,
        jurisdiction: 'PMR',
      };
      expect(JSON.stringify(await audit.read(auditor.secret, query))).not.toContain(a.id);
      expect(JSON.stringify(await audit.read(secret, query))).toContain(a.id);
    });
    it('binds signed keyset pages to scope and warns about normalized duplicates', async () => {
      const { cmd, scope, secret, md } = await setup();
      const categories = { ...scope, resource: 'categories' };
      for (let i = 0; i < 3; i++)
        await write(secret, {
          ...cmd,
          ...categories,
          key: randomUUID(),
          data: { name: 'A', direction: 'income' },
        });
      const first = await read(secret, { ...categories, limit: '2' });
      if (!('items' in first) || !first.nextCursor) throw new Error('missing cursor');
      const cursor = first.nextCursor;
      const next = await read(secret, { ...categories, cursor });
      if (!('items' in next)) throw new Error('missing page');
      expect(new Set([...first.items, ...next.items].map((r) => r.id)).size).toBe(3);
      for (const input of [
        { cursor: cursor + 'a' },
        { cursor, archived: 'true' },
        { cursor, registrationId: md.id, jurisdiction: 'MOLDOVA' },
      ])
        await expect(read(secret, { ...categories, ...input })).rejects.toMatchObject({
          status: 400,
        });
      const data = {
        name: 'Ｆoo',
        taxId: 'ID',
        type: 'individual',
        role: 'both',
        registration: '',
        address: '',
        email: '',
        contact: '',
        phone: '',
        bankDetails: '',
        note: '',
      };
      const party = { ...cmd, resource: 'counterparties', data };
      await write(secret, party);
      for (const fields of [
        { name: 'foo', taxId: '' },
        { name: 'Bar', taxId: ' id ' },
      ])
        await expect(
          write(secret, { ...party, key: randomUUID(), data: { ...data, ...fields } }),
        ).rejects.toMatchObject({ code: 'duplicate' });
      await write(secret, { ...party, key: randomUUID(), data: { ...data, allowDuplicate: true } });
      await write(secret, {
        ...party,
        key: randomUUID(),
        registrationId: md.id,
        jurisdiction: 'MOLDOVA',
      });
    });
    it('rolls back account, opening and receipt when audit fails', async () => {
      const { cmd, secret, f } = await setup();
      await db.$executeRaw`ALTER TABLE access_audit_events ADD CONSTRAINT fail_finance CHECK(action <> 'finance.accounts.create' OR outcome <> 'success') NOT VALID`;
      try {
        await expect(write(secret, cmd)).rejects.toThrow();
        for (const count of [
          await db.financialAccount.count({ where: { companyId: f.companyId } }),
          await db.openingBalance.count({ where: { companyId: f.companyId } }),
          await db.financeCommandReceipt.count({ where: { key: cmd.key } }),
        ])
          expect(count).toBe(0);
      } finally {
        await db.$executeRaw`ALTER TABLE access_audit_events DROP CONSTRAINT fail_finance`;
      }
    });
    it.each(['session', 'role'])('checks %s revocation after lock wait', async (cause) => {
      const { f, pmr, cmd } = await setup();
      const member = await f.join();
      const grant = await f.grant(
        member.membershipId,
        await f.role(['finance.read', 'finance.create', 'finance.confirm']),
        pmr.id,
      );
      const { pending } = await db.$transaction(async (tx) => {
        if (cause === 'session')
          await tx.$queryRaw`SELECT id FROM users WHERE id=${member.userId}::uuid FOR UPDATE`;
        else await tx.$queryRaw`SELECT id FROM companies WHERE id=${f.companyId}::uuid FOR UPDATE`;
        const pending = write(member.secret, cmd);
        await expect
          .poll(
            async () => {
              await tx.$queryRaw`SELECT pg_stat_clear_snapshot()::text`;
              const rows = await tx.$queryRaw<
                { pid: number }[]
              >`SELECT pid FROM pg_stat_activity WHERE pg_backend_pid()=ANY(pg_blocking_pids(pid))`;
              return rows.length;
            },
            { timeout: 2000, interval: 20 },
          )
          .toBeGreaterThan(0);
        if (cause === 'session')
          await tx.session.updateMany({
            where: { userId: member.userId },
            data: { revokedAt: new Date() },
          });
        else
          await tx.roleAssignment.update({
            where: { id: grant.targetId },
            data: { revokedAt: new Date() },
          });
        return { pending };
      });
      await expect(pending).rejects.toMatchObject({ status: cause === 'session' ? 401 : 404 });
      expect(await db.financialAccount.count({ where: { companyId: f.companyId } })).toBe(0);
    });
    it('protects HTTP writes with exact origin and session', async () => {
      const { f, pmr, secret, data } = await setup();
      const origin = 'http://localhost:3000';
      const config = () => ({ origin, cookie: 'sid', secret: randomUUID(), mailOrigin: origin });
      const request = (site: string, cookie: string) =>
        financeRequest(
          new NextRequest(origin + '/api', {
            method: 'POST',
            headers: {
              origin: site,
              cookie: 'sid=' + cookie,
              'content-type': 'application/json',
              'idempotency-key': randomUUID(),
            },
            body: JSON.stringify({ registrationId: pmr.id, jurisdiction: 'PMR', data }),
          }),
          f.companyId,
          ['accounts'],
          config,
          () => unit,
        );
      expect((await request(origin + '0', secret)).status).toBe(403);
      expect((await request(origin, 'invalid')).status).toBe(401);
      expect((await request(origin, secret)).status).toBe(200);
    });
  });
}

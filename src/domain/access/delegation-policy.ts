import type { Permission } from './permissions';
import { businessCodes, registrationCodes } from './protected-read-policy';

export type ScopedGrant = {
  registrationId: string | null;
  expiresAt: Date | null;
  codes: readonly string[];
};

export function codesInScope(codes: readonly string[], registrationId: string | null) {
  const catalog = registrationId === null ? businessCodes : registrationCodes;
  return catalog.filter((code) => codes.includes(code));
}

export function coversGrant(
  grants: readonly (ScopedGrant & { registrationUntil?: Date | null })[],
  proposed: ScopedGrant,
  now: Date,
) {
  const codes: readonly Permission[] = codesInScope(proposed.codes, proposed.registrationId);
  return (
    codes.length > 0 &&
    codes.every((code) =>
      grants.some(
        (grant) =>
          (grant.registrationId === null || grant.registrationId === proposed.registrationId) &&
          grant.codes.includes(code) &&
          (!grant.registrationUntil || grant.registrationUntil > now) &&
          (grant.expiresAt === null ||
            (grant.expiresAt > now &&
              proposed.expiresAt !== null &&
              grant.expiresAt >= proposed.expiresAt)),
      ),
    )
  );
}

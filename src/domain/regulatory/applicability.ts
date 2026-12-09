import type { RegulatoryId, RegulatoryJurisdiction } from './catalog';

export type RegulatoryRegistration = {
  [J in RegulatoryJurisdiction]: {
    readonly id: string;
    readonly companyId: string;
    readonly jurisdiction: J;
    readonly authorityId: RegulatoryId<J>;
    readonly registeredFrom: string;
    readonly registeredUntil: string | null;
  };
}[RegulatoryJurisdiction];

export type RegulatoryObligation = {
  [J in RegulatoryJurisdiction]: {
    readonly jurisdiction: J;
    readonly companyId: string;
    readonly registrationId: string;
    readonly currency: string;
    readonly taxRegimeId: RegulatoryId<J>;
    readonly taxpayerCategoryId: RegulatoryId<J>;
    readonly period: {
      readonly from: string;
      readonly until: string;
    };
    readonly ruleVersionId: RegulatoryId<J>;
    readonly legalBasis: readonly [RegulatoryId<J>, ...RegulatoryId<J>[]];
    readonly reportingFormVersionId: RegulatoryId<J> | null;
    readonly applicableOn: string;
    readonly transitionProvisionVersionId: RegulatoryId<J> | null;
    readonly correctsFilingId: string | null;
  };
}[RegulatoryJurisdiction];

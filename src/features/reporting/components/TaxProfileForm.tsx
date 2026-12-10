import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { DatePicker, Input, Select } from '@/components/forms/Controls';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import type { TaxProfile, TaxProfileInput } from '@/domain/taxes/profile';
import { DetailList } from '@/features/finance/components/FinanceFields';
import { regulatoryJurisdiction } from '@/domain/reporting/obligations';
import { taxRegimes } from '../regulatory';
import { useReportingActions, type ReportingSession } from '../use-reporting';
import { ActionFeedback, Field } from './common';

const textFields = [
  'legalForm',
  'taxpayerIdentifier',
  'taxpayerCategory',
  'activity',
  'accountingMethod',
] as const;
const dates = ['registrationDate', 'effectiveFrom', 'effectiveUntil'] as const;

export function TaxProfileForm({
  session,
  profile,
}: {
  session: ReportingSession;
  profile?: TaxProfile;
}) {
  const t = useTranslations('Reporting');
  const current = profile?.current;
  const [expected, setExpected] = useState(profile?.history[0]?.version ?? 0);
  const [values, setValues] = useState<TaxProfileInput>(
    current ?? {
      legalForm: null,
      taxpayerIdentifier: null,
      taxRegime: null,
      taxpayerCategory: null,
      activity: null,
      registrationDate: null,
      accountingMethod: null,
      employer: 'unknown',
      vat: 'unknown',
      effectiveFrom: session.period?.start ?? session.finance.today,
      effectiveUntil: null,
    },
  );
  const actions = useReportingActions(session);
  const scope = session.scope;
  if (!scope) return null;
  const regimes = taxRegimes.filter(
    (row) => row.jurisdiction === regulatoryJurisdiction[scope.jurisdiction],
  );
  return (
    <div className="grid gap-4">
      <Card className="grid gap-4">
        <p className="text-sm text-muted-foreground">{t('profileHint')}</p>
        <DetailList
          rows={[
            [t('companyId'), scope.companyId],
            [t('registration'), scope.registrationId],
            [t('verification'), t('unverified')],
            [t('ruleSet'), t('unknown')],
            [t('sections.obligations'), t('unverified')],
          ]}
        />
        <form
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            void actions
              .run({
                type: 'profile',
                input: values,
                expected,
              })
              .then((updated) => {
                if (updated) setExpected(expected + 1);
              });
          }}
        >
          {textFields.map((field) => (
            <Field
              key={field}
              label={
                field === 'taxpayerIdentifier'
                  ? t(`profileFields.identifier.${scope.jurisdiction}`)
                  : t(`profileFields.${field}`)
              }
            >
              {(props) => (
                <Input
                  {...props}
                  placeholder={t('unknown')}
                  value={values[field] ?? ''}
                  maxLength={160}
                  onChange={(e) => setValues({ ...values, [field]: e.target.value || null })}
                />
              )}
            </Field>
          ))}
          <Field label={t('sections.regimes')}>
            {(props) => (
              <Select
                {...props}
                value={values.taxRegime ?? ''}
                onChange={(e) => setValues({ ...values, taxRegime: e.target.value || null })}
              >
                <option value="">{t('unknown')}</option>
                {regimes.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.officialName}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t('profileFields.employer')}>
            {(props) => (
              <Select
                {...props}
                value={values.employer}
                onChange={(e) =>
                  setValues({
                    ...values,
                    employer:
                      e.target.value === 'yes' ? 'yes' : e.target.value === 'no' ? 'no' : 'unknown',
                  })
                }
              >
                {(['unknown', 'yes', 'no'] as const).map((value) => (
                  <option key={value} value={value}>
                    {t(`answer.${value}`)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t('profileFields.vat')}>
            {(props) => (
              <Select
                {...props}
                value={values.vat}
                onChange={(e) =>
                  setValues({
                    ...values,
                    vat:
                      e.target.value === 'yes'
                        ? 'yes'
                        : e.target.value === 'no'
                          ? 'no'
                          : e.target.value === 'notApplicable'
                            ? 'notApplicable'
                            : 'unknown',
                  })
                }
              >
                {(['unknown', 'yes', 'no', 'notApplicable'] as const).map((value) => (
                  <option key={value} value={value}>
                    {t(`answer.${value}`)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {dates.map((field) => (
            <Field key={field} label={t(`profileFields.${field}`)}>
              {(props) => (
                <DatePicker
                  {...props}
                  required={field === 'effectiveFrom'}
                  value={values[field] ?? ''}
                  onChange={(e) =>
                    setValues({
                      ...values,
                      [field]: field === 'effectiveFrom' ? e.target.value : e.target.value || null,
                    })
                  }
                />
              )}
            </Field>
          ))}
          <div className="sm:col-span-2 xl:col-span-3">
            <Button type="submit" disabled={actions.busy}>
              {t('saveProfile')}
            </Button>
          </div>
        </form>
        <ActionFeedback feedback={actions.feedback} />
      </Card>
      {!!profile?.history.length && (
        <Card className="grid gap-3">
          <h2 className="font-semibold">{t('sections.history')}</h2>
          {profile.history.map((row) => (
            <details key={row.version} className="min-w-0">
              <summary className="cursor-pointer wrap-anywhere text-sm">
                {t('versionNumber', { number: row.version })} · {row.effectiveFrom} →{' '}
                {row.effectiveUntil ?? t('unknown')} · {row.actor}
              </summary>
              <DetailList
                rows={[
                  ...textFields.map((key): [string, string] => [
                    key === 'taxpayerIdentifier'
                      ? t(`profileFields.identifier.${scope.jurisdiction}`)
                      : t(`profileFields.${key}`),
                    row[key] || t('unknown'),
                  ]),
                  [
                    t('sections.regimes'),
                    regimes.find((regime) => regime.id === row.taxRegime)?.officialName ??
                      t('unknown'),
                  ],
                  [t('profileFields.registrationDate'), row.registrationDate ?? t('unknown')],
                  [t('profileFields.employer'), t(`answer.${row.employer}`)],
                  [t('profileFields.vat'), t(`answer.${row.vat}`)],
                ]}
              />
            </details>
          ))}
        </Card>
      )}
    </div>
  );
}

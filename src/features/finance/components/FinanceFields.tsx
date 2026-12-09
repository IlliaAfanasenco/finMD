'use client';

import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Input, Select, Textarea } from '@/components/forms/Controls';
import { FormField } from '@/components/forms/Fields';
import { Button } from '@/components/ui/Button';

export function TextField({
  label,
  multiline,
  ...props
}: ComponentProps<typeof Input> & {
  label: string;
  multiline?: boolean;
}) {
  const id = useId();
  return (
    <FormField id={id} label={label}>
      {(field) =>
        multiline ? (
          <Textarea
            {...field}
            name={props.name}
            defaultValue={props.defaultValue}
            required={props.required}
            maxLength={props.maxLength ?? 2000}
          />
        ) : (
          <Input {...field} maxLength={200} {...props} />
        )
      }
    </FormField>
  );
}

export type Choice = { value: string; label: string };
export function choices<T extends string>(
  values: readonly T[],
  label: (value: T) => string,
): Choice[] {
  return values.map((value) => ({ value, label: label(value) }));
}

export function ChoiceField({
  label,
  options,
  blank,
  ...props
}: ComponentProps<typeof Select> & {
  label: string;
  options: readonly Choice[];
  blank?: string;
}) {
  const id = useId();
  return (
    <FormField id={id} label={label}>
      {(field) => (
        <Select {...field} {...props}>
          {blank !== undefined && <option value="">{blank}</option>}
          {options.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      )}
    </FormField>
  );
}

export function DocumentPicker({
  documents,
  initial = [],
  registrationId,
}: {
  documents: readonly { id: string; title: string; registrationId?: string; archived?: boolean }[];
  registrationId?: string;
  initial?: string[];
}) {
  const t = useTranslations('Finance');
  const [selected, setSelected] = useState(initial);
  const eligible = documents.filter(
    (row) => !registrationId || row.registrationId === registrationId,
  );
  const scopedSelection = selected.filter((id) => eligible.some((row) => row.id === id));
  return (
    <div className="grid gap-1">
      <ChoiceField
        label={t('addDocument')}
        value=""
        blank={t('select')}
        options={eligible
          .filter(({ id, archived }) => !archived && !selected.includes(id))
          .map(({ id, title }) => ({ value: id, label: title }))}
        onChange={(event) => {
          if (event.target.value) setSelected([...selected, event.target.value]);
        }}
      />
      <ul className="grid gap-1">
        {scopedSelection.map((id) => (
          <li className="flex items-center justify-between gap-2 text-sm" key={id}>
            <input type="hidden" name="documentIds" value={id} />
            <span className="wrap-anywhere">
              {documents.find((doc) => doc.id === id)?.title ?? id}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setSelected(selected.filter((item) => item !== id))}
            >
              {t('remove')}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DetailList({ rows }: { rows: readonly (readonly [string, ReactNode])[] }) {
  return (
    <dl className="grid gap-3 text-sm sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-medium wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

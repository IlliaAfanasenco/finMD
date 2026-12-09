'use client';
import { useId } from 'react';
import { DatePicker } from './Controls';
import { FormField } from './Fields';

export type DateRange = { start: string; end: string };

export function DateRangePicker({
  label,
  startLabel,
  endLabel,
  value,
  onValueChange,
  disabled,
}: {
  label: string;
  startLabel: string;
  endLabel: string;
  value: DateRange;
  onValueChange: (range: DateRange) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="mb-2 text-sm font-semibold">{label}</legend>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <FormField id={id + '-start'} label={startLabel}>
          {(field) => (
            <DatePicker
              {...field}
              max={value.end || undefined}
              value={value.start}
              onChange={(event) => onValueChange({ ...value, start: event.target.value })}
            />
          )}
        </FormField>
        <FormField id={id + '-end'} label={endLabel}>
          {(field) => (
            <DatePicker
              {...field}
              min={value.start || undefined}
              value={value.end}
              onChange={(event) => onValueChange({ ...value, end: event.target.value })}
            />
          )}
        </FormField>
      </div>
    </fieldset>
  );
}

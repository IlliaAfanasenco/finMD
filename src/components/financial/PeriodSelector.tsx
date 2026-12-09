'use client';
import { useId } from 'react';
import { Select } from '@/components/forms/Controls';
import { FormField } from '@/components/forms/Fields';

export function PeriodSelector<T extends string>({
  label,
  value,
  options,
  onValueChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onValueChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <FormField id={id} label={label}>
      {(field) => (
        <Select
          {...field}
          value={value}
          onChange={(event) => {
            const selection = options.find((option) => option.value === event.target.value);
            if (selection) onValueChange(selection.value);
          }}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      )}
    </FormField>
  );
}

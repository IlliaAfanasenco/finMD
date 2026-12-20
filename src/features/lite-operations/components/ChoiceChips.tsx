import type { ReactNode } from 'react';

export function ChoiceChips({
  legend,
  hint,
  name,
  value,
  options,
  onValueChange,
  children,
}: {
  legend: string;
  hint?: string;
  name: string;
  value: string;
  options: readonly { value: string; label: string; detail?: string }[];
  onValueChange: (value: string) => void;
  children?: ReactNode;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm font-semibold">
        {legend}
        {hint && <span className="font-normal text-muted-foreground"> · {hint}</span>}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label key={option.value} className="relative min-w-0 cursor-pointer">
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onValueChange(option.value)}
              className="peer absolute inset-0 size-full cursor-pointer opacity-0"
            />
            <span className="grid min-h-11 content-center rounded-md border border-input bg-card px-3 py-1.5 text-sm font-medium wrap-anywhere peer-checked:border-primary peer-checked:bg-secondary peer-checked:font-semibold peer-checked:text-secondary-foreground peer-checked:ring-1 peer-checked:ring-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring">
              {option.label}
              {option.detail && (
                <span className="text-xs font-normal tabular-nums">{option.detail}</span>
              )}
            </span>
          </label>
        ))}
        {children}
      </div>
    </fieldset>
  );
}

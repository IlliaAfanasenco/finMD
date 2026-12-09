'use client';
import { useId, useRef } from 'react';
import { X } from 'lucide-react';
import { IconButton } from '@/components/ui/Button';
import { Input } from './Controls';
import { FormField } from './Fields';

export function FileUpload({
  label,
  description,
  clearLabel,
  files,
  onFilesChange,
  accept,
  error,
  multiple,
  disabled,
}: {
  label: string;
  description?: string;
  clearLabel: string;
  files: readonly File[];
  onFilesChange: (files: File[]) => void;
  accept?: string;
  error?: string;
  multiple?: boolean;
  disabled?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="grid min-w-0 gap-2">
      <FormField id={id} label={label} description={description} error={error} disabled={disabled}>
        {(field) => (
          <Input
            {...field}
            ref={input}
            type="file"
            accept={accept}
            multiple={multiple}
            onChange={(event) => onFilesChange(Array.from(event.target.files ?? []))}
            className="py-2 file:me-2 file:max-w-full file:rounded-sm file:bg-secondary file:px-2 file:py-1 file:text-secondary-foreground"
          />
        )}
      </FormField>
      {files.length ? (
        <div className="flex min-w-0 items-center justify-between gap-2 rounded-md bg-muted ps-3">
          <ul className="min-w-0 text-sm" aria-live="polite">
            {files.map((file, index) => (
              <li key={file.name + '-' + index} className="break-all">
                {file.name}
              </li>
            ))}
          </ul>
          <IconButton
            label={clearLabel}
            disabled={disabled}
            onClick={() => {
              if (input.current) input.current.value = '';
              onFilesChange([]);
              input.current?.focus();
            }}
          >
            <X aria-hidden="true" />
          </IconButton>
        </div>
      ) : null}
    </div>
  );
}

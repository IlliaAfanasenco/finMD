// One JSON line per unexpected failure, for the host's log collector. It carries the kind of
// error and its database code only: messages and parameters can hold personal or financial data.
export function logUnexpected(area: string, error: unknown) {
  const failure = error instanceof Error ? error : undefined;
  const code =
    error && typeof error === 'object' && 'code' in error ? String(error.code).slice(0, 40) : '';
  console.error(
    JSON.stringify({
      level: 'error',
      area,
      name: failure?.name ?? typeof error,
      code,
      time: new Date().toISOString(),
    }),
  );
}

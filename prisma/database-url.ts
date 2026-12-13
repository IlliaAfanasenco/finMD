export function parseDatabaseUrl(value: string | undefined, variable: string): URL {
  // URL.canParse avoids including the original connection string in an error.
  if (!value || !URL.canParse(value)) {
    throw new Error(`${variable} must be a PostgreSQL connection URL.`);
  }

  const url = new URL(value);
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !url.hostname ||
    !/^\/[^/]+$/.test(url.pathname) ||
    url.hash
  ) {
    throw new Error(`${variable} must specify a PostgreSQL host and database.`);
  }

  return url;
}

export function localDatabaseUrl(value: string | undefined, variable: string, database: string) {
  const url = parseDatabaseUrl(value, variable);
  if (
    !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
    url.pathname !== `/${database}` ||
    url.search
  ) {
    throw new Error(`${variable} must point to local database ${database} without URL options.`);
  }
  return url;
}

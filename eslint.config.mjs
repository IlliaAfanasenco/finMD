import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores(['.next/**', 'out/**', 'prisma/generated/**', 'next-env.d.ts']),
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/server/database/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@prisma/**', '**/prisma/**'],
              message: 'Keep Prisma imports in the server database infrastructure.',
            },
          ],
        },
      ],
    },
  },
]);

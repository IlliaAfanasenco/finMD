'use client';

// The last resort when even the layout fails: no providers, so plain text in all three languages.
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="ru">
      <body style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem', textAlign: 'center' }}>
        <h1>Что-то пошло не так · A apărut o eroare · Something went wrong</h1>
        <button type="button" onClick={reset} style={{ minHeight: 44, padding: '0 1rem' }}>
          Повторить · Reîncercați · Try again
        </button>
      </body>
    </html>
  );
}

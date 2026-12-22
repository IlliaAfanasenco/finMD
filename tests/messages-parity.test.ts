import { describe, expect, it } from 'vitest';
import en from '../messages/en.json';
import ro from '../messages/ro.json';
import ru from '../messages/ru.json';

function keys(value: unknown, prefix = ''): string[] {
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([key, child]) => keys(child, prefix + key + '.'));
  return [prefix.slice(0, -1)];
}
function texts(value: unknown, prefix = ''): [string, string][] {
  if (typeof value === 'string') return [[prefix.slice(0, -1), value]];
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([key, child]) => texts(child, prefix + key + '.'));
  return [];
}
const placeholders = (text: string) =>
  [...text.matchAll(/\{(\w+)\s*[,}]/g)].map((m) => m[1]).sort();

describe('messages', () => {
  it('have the same keys in ru, ro and en', () => {
    const base = keys(en).sort();
    expect(keys(ru).sort()).toEqual(base);
    expect(keys(ro).sort()).toEqual(base);
  });
  it('use the same placeholders in every language', () => {
    const reference = new Map(texts(en));
    for (const [name, locale] of [
      ['ru', ru],
      ['ro', ro],
    ] as const)
      for (const [key, text] of texts(locale))
        expect(placeholders(text), `${name}:${key}`).toEqual(
          placeholders(reference.get(key) ?? ''),
        );
  });
  it('leave no empty text', () => {
    for (const locale of [en, ro, ru])
      for (const [key, text] of texts(locale)) expect(text.trim(), key).not.toBe('');
  });
});

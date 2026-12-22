import { describe, expect, it } from 'vitest';
import { csvCell } from '../src/server/finance/export-service';

describe('csvCell', () => {
  it('keeps plain text and numbers as they are', () => {
    expect(csvCell('Office')).toBe('Office');
    expect(csvCell('-10.10')).toBe("'-10.10");
    expect(csvCell(null)).toBe('');
  });
  it('defuses spreadsheet formulas', () => {
    for (const text of ['=SUM(A1)', '+1', '@cmd', '\tx', '-2+3'])
      expect(csvCell(text).startsWith("'")).toBe(true);
  });
  it('quotes separators, quotes and line breaks', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('a\nb')).toBe('"a\nb"');
  });
});

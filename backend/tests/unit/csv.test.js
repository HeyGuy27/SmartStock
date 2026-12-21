import { describe, it, expect } from 'vitest';
import { parseCsv, escapeCsvValue } from '../../lib/csv.js';

describe('parseCsv', () => {
  it('parses plain rows with LF and CRLF', () => {
    expect(parseCsv('a,b\n1,2\n')).toEqual([['a', 'b'], ['1', '2']]);
    expect(parseCsv('a,b\r\n1,2\r\n')).toEqual([['a', 'b'], ['1', '2']]);
    expect(parseCsv('a,b\r1,2')).toEqual([['a', 'b'], ['1', '2']]);
  });

  it('strips a UTF-8 BOM', () => {
    expect(parseCsv('﻿sku,name\nX,Y')).toEqual([['sku', 'name'], ['X', 'Y']]);
  });

  it('handles quoted fields with commas, escaped quotes and newlines', () => {
    const csv = 'sku,name\nA1,"Widget, large"\nA2,"Say ""hi"""\nA3,"line1\nline2"';
    expect(parseCsv(csv)).toEqual([
      ['sku', 'name'],
      ['A1', 'Widget, large'],
      ['A2', 'Say "hi"'],
      ['A3', 'line1\nline2'],
    ]);
  });

  it('keeps empty fields and a final row without trailing newline', () => {
    expect(parseCsv('a,b,c\n1,,3')).toEqual([['a', 'b', 'c'], ['1', '', '3']]);
    expect(parseCsv('')).toEqual([]);
  });

  it('throws on an unterminated quoted field', () => {
    expect(() => parseCsv('a,b\n"oops,2')).toThrow(/Unterminated/);
  });
});

describe('escapeCsvValue', () => {
  it('quotes only when needed and round-trips through parseCsv', () => {
    expect(escapeCsvValue('plain')).toBe('plain');
    expect(escapeCsvValue('a,b')).toBe('"a,b"');
    expect(escapeCsvValue('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvValue(null)).toBe('');
    const row = ['A1', 'Widget, "large"', 5].map(escapeCsvValue).join(',');
    expect(parseCsv(row)).toEqual([['A1', 'Widget, "large"', '5']]);
  });
});

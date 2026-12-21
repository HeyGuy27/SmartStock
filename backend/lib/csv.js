// Minimal RFC 4180 CSV parser — enough for inventory import without a new dependency.
// Handles: UTF-8 BOM, CRLF / LF / CR line endings, quoted fields containing commas,
// quotes (escaped as "") and newlines. Throws on an unterminated quoted field.
export function parseCsv(text) {
  if (typeof text !== 'string') throw new Error('CSV content must be a string');
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  // Distinguishes "empty file / trailing newline" from a real final empty field.
  let fieldStarted = false;

  const endField = () => {
    row.push(field);
    field = '';
    fieldStarted = false;
  };
  const endRow = () => {
    endField();
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"' && field === '' && !fieldStarted) {
      inQuotes = true;
      fieldStarted = true;
    } else if (ch === ',') {
      endField();
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && src[i + 1] === '\n') i += 1;
      endRow();
    } else {
      field += ch;
      fieldStarted = true;
    }
  }
  if (inQuotes) throw new Error('Unterminated quoted field in CSV');
  // Flush a final row that has no trailing newline.
  if (fieldStarted || field !== '' || row.length > 0) endRow();

  return rows;
}

// Escapes one value for CSV output (used by tests / future server-side export).
export function escapeCsvValue(value) {
  const s = value === null || value === undefined ? '' : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Detects CSV delimiter (comma, semicolon, or tab) from the first header line outside quotes (DAT-6).
 */
export function detectCsvDelimiter(source: string): ',' | ';' | '\t' {
  const firstLineEnd = source.search(/\r?\n/);
  const headerLine = firstLineEnd === -1 ? source : source.slice(0, firstLineEnd);
  let quoted = false;
  let commas = 0;
  let semicolons = 0;
  let tabs = 0;
  for (let i = 0; i < headerLine.length; i++) {
    const ch = headerLine[i];
    if (ch === '"') {
      if (quoted && headerLine[i + 1] === '"') i++;
      else quoted = !quoted;
    } else if (!quoted) {
      if (ch === ',') commas++;
      else if (ch === ';') semicolons++;
      else if (ch === '\t') tabs++;
    }
  }
  if (tabs > commas && tabs >= semicolons && tabs > 0) return '\t';
  if (semicolons > commas && semicolons > 0) return ';';
  return ',';
}

/** RFC 4180 fields: BOM, escaped quotes, CRLF, embedded newlines, and auto-detected `,` / `;` / `\t`. */
export function parseCSV(text: string): Record<string, string>[] {
  const source = text.replace(/^\uFEFF/, '');
  const delimiter = detectCsvDelimiter(source);
  const records: string[][] = [];
  let record: string[] = [],
    field = '',
    quoted = false,
    wasQuoted = false,
    closedQuote = false;
  const pushField = () => {
    record.push(wasQuoted ? field : field.trim());
    field = '';
    wasQuoted = false;
    closedQuote = false;
  };
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (ch === '"') {
      if (quoted && source[i + 1] === '"') {
        field += '"';
        i++;
      } else if (quoted) {
        quoted = false;
        closedQuote = true;
      } else if (closedQuote || field.trim())
        throw new Error('Dấu ngoặc kép CSV không hợp lệ.');
      else {
        quoted = true;
        wasQuoted = true;
        field = '';
      }
    } else if (ch === delimiter && !quoted) {
      pushField();
    } else if ((ch === '\n' || ch === '\r') && !quoted) {
      if (ch === '\r' && source[i + 1] === '\n') i++;
      pushField();
      records.push(record);
      record = [];
    } else if (closedQuote) {
      if (!/\s/.test(ch))
        throw new Error('CSV có ký tự thừa sau dấu ngoặc kép đóng.');
    } else field += ch;
  }
  if (quoted) throw new Error('CSV có ô chưa đóng dấu ngoặc kép.');
  if (field || record.length || wasQuoted) {
    pushField();
    records.push(record);
  }
  const header = records.shift()?.map((h) => h.toLowerCase().trim()) ?? [];
  if (!header.length) return [];
  if (header.some((h) => !h) || new Set(header).size !== header.length)
    throw new Error('Tên cột CSV trống hoặc trùng nhau.');
  return records
    .filter((row) => row.some(Boolean))
    .map((row, index) => {
      if (row.length !== header.length)
        throw new Error(`Dòng ${index + 2}: số ô không khớp tiêu đề.`);
      return Object.fromEntries(header.map((key, i) => [key, row[i]]));
    });
}

/** Prevent spreadsheet formulas in exported user-controlled cells. */
export function csvCell(value: unknown) {
  let text = String(value ?? '');
  if (/^[\s]*[=+@\-]/.test(text) && typeof value !== 'number')
    text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

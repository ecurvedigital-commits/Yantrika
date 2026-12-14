/** Escapes a value for CSV, neutralising spreadsheet formula injection. */
export function csvCell(value) {
  if (value === null || value === undefined) return "";
  let text = value instanceof Date ? value.toISOString() : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (/[",\n\r]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function csvRow(values) {
  return `${values.map(csvCell).join(",")}\r\n`;
}

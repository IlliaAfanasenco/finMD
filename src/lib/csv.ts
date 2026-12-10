export const demoWatermark = 'DEMO — NOT FOR OFFICIAL SUBMISSION';

export function csvText(value: string) {
  // Guard spreadsheet formulas in user-supplied names and localized text columns.
  const text = /^[\s\u0000-\u001f]*[=+\-@]|^[\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function markDemoCsv(contents: string) {
  return '\uFEFF' + csvText(demoWatermark) + '\r\n' + contents.replace(/^\uFEFF/, '');
}

export function downloadCsv(contents: string, fileName: string) {
  const url = URL.createObjectURL(
    new Blob([markDemoCsv(contents)], { type: 'text/csv;charset=utf-8' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

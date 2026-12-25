/** Saves text as a file. The mark at the start makes Excel read a CSV as UTF-8. */
export function download(name: string, text: string, type: 'text/csv' | 'application/json') {
  const url = URL.createObjectURL(new Blob([type === 'text/csv' ? `\uFEFF${text}` : text], { type: `${type};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

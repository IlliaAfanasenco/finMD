export function fieldText(data: FormData, name: string) {
  const value = data.get(name);
  return typeof value === 'string' ? value.trim() : '';
}

export function decimalText(data: FormData, name: string) {
  return fieldText(data, name).replace(',', '.');
}

export function documentIds(data: FormData) {
  return [...new Set(data.getAll('documentIds').filter((id) => typeof id === 'string'))];
}

export function migrateStorageKey(oldKey: string, key: string) {
  const current = localStorage.getItem(key);
  const previous = localStorage.getItem(oldKey);
  if (previous === null) return current;
  if (current === null) localStorage.setItem(key, previous);
  localStorage.removeItem(oldKey);
  return current ?? previous;
}

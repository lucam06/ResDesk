// Kleine Texthilfen für Namen

/** "Anna Beispiel" → "AB" */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

/** "Anna Beispiel" → "Anna" */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name
}

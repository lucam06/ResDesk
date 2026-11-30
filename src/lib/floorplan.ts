// Gemeinsame Rechenhilfen für Grundriss (Buchungsseite) und Grundriss-Editor (Admin)

export interface Placed {
  col: number | null
  row: number | null
  span?: number // Zeilen (Räume)
}

/** Zeilen, in denen etwas steht */
export function usedRows(items: Placed[]): Set<number> {
  const rows = new Set<number>()
  for (const it of items) {
    if (it.col === null || it.row === null) continue
    for (let r = it.row; r < it.row + (it.span ?? 1); r++) rows.add(r)
  }
  return rows
}

/** CSS grid-template-rows: belegte Zeilen normal hoch, leere Zeilen als schmaler Gang */
export function rowTemplate(rows: number, used: Set<number>, gap = 'var(--space-5)'): string {
  return Array.from({ length: rows }, (_, i) => (used.has(i + 1) ? 'auto' : gap)).join(' ')
}

/** Umrandung der Bürofläche: kleinstes Rechteck um alle platzierten Plätze */
export function floorBox(items: Placed[]) {
  const placed = items.filter(
    (it): it is { col: number; row: number } => it.col !== null && it.row !== null,
  )
  if (!placed.length) return null
  const colsUsed = placed.map((p) => p.col)
  const rowsUsed = placed.map((p) => p.row)
  return {
    gridColumn: `${Math.min(...colsUsed)} / ${Math.max(...colsUsed) + 1}`,
    gridRow: `${Math.min(...rowsUsed)} / ${Math.max(...rowsUsed) + 1}`,
  }
}

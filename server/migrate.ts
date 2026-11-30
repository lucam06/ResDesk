import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { sql } from './db.ts'

const MIGRATIONS_DIR = join(import.meta.dirname, '..', 'db', 'migrations')

/** Führt alle noch nicht angewendeten SQL-Dateien aus db/migrations der Reihe nach aus. */
export async function migrate(): Promise<void> {
  await sql`
    create table if not exists schema_migrations (
      name       text primary key,
      applied_at timestamptz not null default now()
    )`

  const applied = new Set(
    (await sql<{ name: string }[]>`select name from schema_migrations`).map((r) => r.name),
  )
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort()

  for (const file of files) {
    if (applied.has(file)) continue
    const content = await readFile(join(MIGRATIONS_DIR, file), 'utf8')
    await sql.begin(async (tx) => {
      await tx.unsafe(content)
      await tx.unsafe('insert into schema_migrations (name) values ($1)', [file])
    })
    console.log(`Migration ausgeführt: ${file}`)
  }
}

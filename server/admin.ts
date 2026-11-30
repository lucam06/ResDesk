// Verwaltung im Browser: Mitglieder, Plätze, Räume (nur für Admins)
import { Hono } from 'hono'
import { normalizeEmail, requireAdmin, requireAuth, type AuthEnv } from './auth.ts'
import { sql } from './db.ts'
import { publish } from './events.ts'
import { STATES } from './holidays.ts'
import { readJson } from './http.ts'
import { getRules, parseRules, saveRules } from './rules.ts'
import { computeStats } from './stats.ts'

export const admin = new Hono<AuthEnv>()

// Jede erfolgreiche Änderung (Plätze, Räume, Grundriss, Namen …) an offene Seiten melden
admin.use('*', async (c, next) => {
  await next()
  if (c.req.method !== 'GET' && c.res.status < 400) publish({ kind: 'resources' })
})

const guard = [requireAuth, requireAdmin] as const
const validId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{1,20}$/.test(v)
const validName = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.trim().length <= 80

// ---- Mitglieder ----
admin.get('/members', ...guard, async (c) => {
  const rows = await sql`
    select m.email, m.display_name, m.is_admin, m.password_hash is not null as has_password,
           (select count(*)::int from desk_bookings b
             where b.member_email = m.email and b.day >= current_date) as upcoming
    from members m
    order by m.display_name`
  return c.json(rows)
})

admin.post('/members', ...guard, async (c) => {
  const body = await readJson(c.req)
  const email = normalizeEmail(body.email)
  if (!email) return c.json({ error: 'Bitte eine gültige E-Mail-Adresse angeben.' }, 400)
  if (!validName(body.displayName)) return c.json({ error: 'Bitte einen Namen angeben.' }, 400)
  await sql`
    insert into members (email, display_name, is_admin)
    values (${email}, ${body.displayName.trim()}, ${body.isAdmin === true})`
  return c.json({ ok: true }, 201)
})

admin.patch('/members/:email', ...guard, async (c) => {
  const email = c.req.param('email').toLowerCase()
  const body = await readJson(c.req)
  if ('displayName' in body) {
    if (!validName(body.displayName)) return c.json({ error: 'Bitte einen Namen angeben.' }, 400)
    await sql`update members set display_name = ${body.displayName.trim()} where email = ${email}`
  }
  if ('isAdmin' in body) {
    if (typeof body.isAdmin !== 'boolean') return c.json({ error: 'Ungültiger Wert.' }, 400)
    if (!body.isAdmin && email === c.get('member').email) {
      return c.json({ error: 'Du kannst dir die Admin-Rechte nicht selbst entziehen.' }, 400)
    }
    await sql`update members set is_admin = ${body.isAdmin} where email = ${email}`
  }
  // Passwort zurücksetzen (z. B. wenn es bekannt geworden ist): Anmeldung dann nur per Code,
  // alle Sitzungen des Mitglieds werden beendet.
  if (body.removePassword === true) {
    await sql`
      update members set password_hash = null, failed_logins = 0, login_locked_until = null
      where email = ${email}`
    await sql`delete from sessions where email = ${email}`
  }
  return c.json({ ok: true })
})

admin.delete('/members/:email', ...guard, async (c) => {
  const email = c.req.param('email').toLowerCase()
  if (email === c.get('member').email) {
    return c.json({ error: 'Du kannst dich nicht selbst entfernen.' }, 400)
  }
  const deleted = await sql`delete from members where email = ${email} returning email`
  if (!deleted.length) return c.json({ error: 'Mitglied nicht gefunden.' }, 404)
  return c.json({ ok: true })
})

// ---- Plätze und Räume ----
const MAX_EQUIPMENT = 8

/** Ausstattung prüfen: Liste kurzer Schlagworte, ohne Dubletten (Groß-/Kleinschreibung egal) */
function parseEquipment(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > MAX_EQUIPMENT) return null
  const result: string[] = []
  for (const item of value) {
    if (typeof item !== 'string') return null
    const tag = item.trim().replace(/\s+/g, ' ')
    if (!tag || tag.length > 30) return null
    if (!result.some((t) => t.toLowerCase() === tag.toLowerCase())) result.push(tag)
  }
  return result
}

for (const kind of ['desks', 'rooms'] as const) {
  const table = sql(kind)

  admin.post(`/${kind}`, ...guard, async (c) => {
    const { id, name } = await readJson(c.req)
    if (!validId(id)) return c.json({ error: 'ID: 1–20 Zeichen, nur Buchstaben, Ziffern, - und _.' }, 400)
    if (!validName(name)) return c.json({ error: 'Bitte einen Namen angeben.' }, 400)
    if (kind === 'desks') {
      await sql`
        insert into desks (id, name, sort_order)
        values (${id}, ${name.trim()}, (select coalesce(max(sort_order), 0) + 1 from desks))`
    } else {
      await sql`insert into rooms (id, name) values (${id}, ${name.trim()})`
    }
    return c.json({ ok: true }, 201)
  })

  admin.patch(`/${kind}/:id`, ...guard, async (c) => {
    const body = await readJson(c.req)
    const id = c.req.param('id')
    const [exists] = await sql`select 1 from ${table} where id = ${id}`
    if (!exists) return c.json({ error: 'Nicht gefunden.' }, 404)

    if ('name' in body) {
      if (!validName(body.name)) return c.json({ error: 'Bitte einen Namen angeben.' }, 400)
      await sql`update ${table} set name = ${body.name.trim()} where id = ${id}`
    }
    if ('equipment' in body) {
      if (kind !== 'desks') return c.json({ error: 'Ausstattung gibt es nur für Plätze.' }, 400)
      const equipment = parseEquipment(body.equipment)
      if (!equipment) {
        return c.json({ error: `Ausstattung: höchstens ${MAX_EQUIPMENT} Einträge mit je 1–30 Zeichen.` }, 400)
      }
      await sql`update desks set equipment = ${equipment} where id = ${id}`
    }
    return c.json({ ok: true })
  })

  // Löscht auch alle Buchungen (on delete cascade) – das Frontend fragt vorher nach.
  admin.delete(`/${kind}/:id`, ...guard, async (c) => {
    const deleted = await sql`delete from ${table} where id = ${c.req.param('id')} returning id`
    if (!deleted.length) return c.json({ error: 'Nicht gefunden.' }, 404)
    return c.json({ ok: true })
  })
}

// ---- Auslastung ----
admin.get('/stats', ...guard, async (c) => {
  const weeks = Number(c.req.query('weeks') ?? 8)
  if (![4, 8, 12, 26, 52].includes(weeks)) return c.json({ error: 'Zeitraum: 4, 8, 12, 26 oder 52 Wochen.' }, 400)
  return c.json(await computeStats(weeks))
})

// ---- Buchungsregeln ----
admin.get('/rules', ...guard, async (c) => c.json({ rules: await getRules(), states: STATES }))

admin.put('/rules', ...guard, async (c) => {
  const rules = parseRules(await readJson(c.req))
  if (typeof rules === 'string') return c.json({ error: rules }, 400)
  await saveRules(rules)
  return c.json({ rules })
})

// ---- Grundriss ----
const CHAIRS = ['top', 'bottom', 'left', 'right']
const int = (v: unknown, min: number, max: number): v is number =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max

interface PlanItem {
  id: string
  col: number | null
  row: number | null
}

/**
 * Grundriss speichern: Rastergröße + Position aller Plätze/Räume.
 * Prüft, dass alles im Raster liegt und sich nichts überlappt.
 */
admin.put('/layout', ...guard, async (c) => {
  const body = await readJson(c.req)
  const { cols, rows } = body
  if (!int(cols, 1, 12) || !int(rows, 1, 30)) {
    return c.json({ error: 'Raster: 1–12 Spalten und 1–30 Zeilen.' }, 400)
  }
  const desks = Array.isArray(body.desks) ? (body.desks as (PlanItem & { chair: string })[]) : []
  const rooms = Array.isArray(body.rooms) ? (body.rooms as (PlanItem & { span: number })[]) : []

  const taken = new Map<string, string>() // "Spalte/Zeile" → ID
  function occupy(id: string, col: number, row: number, span: number): string | null {
    for (let r = row; r < row + span; r++) {
      const key = `${col}/${r}`
      if (taken.has(key)) return `${id} überlappt mit ${taken.get(key)}.`
      taken.set(key, id)
    }
    return null
  }

  for (const item of [...desks, ...rooms]) {
    if (typeof item?.id !== 'string') return c.json({ error: 'Ungültiger Eintrag.' }, 400)
    const span = 'span' in item ? item.span : 1
    if (!int(span, 1, 6)) return c.json({ error: `${item.id}: Höhe 1–6 Zeilen.` }, 400)
    if (item.col === null || item.row === null) continue // nicht im Grundriss
    if (!int(item.col, 1, cols) || !int(item.row, 1, rows) || item.row + span - 1 > rows) {
      return c.json({ error: `${item.id} liegt außerhalb des Rasters.` }, 400)
    }
    const overlap = occupy(item.id, item.col, item.row, span)
    if (overlap) return c.json({ error: overlap }, 400)
  }
  for (const d of desks) {
    if (!CHAIRS.includes(d.chair)) return c.json({ error: `${d.id}: ungültige Stuhlseite.` }, 400)
  }

  await sql.begin(async (tx) => {
    await tx`
      insert into settings (key, value) values ('floor_plan', ${tx.json({ cols, rows })})
      on conflict (key) do update set value = excluded.value`
    for (const d of desks) {
      await tx`update desks set plan_col = ${d.col}, plan_row = ${d.row}, chair = ${d.chair} where id = ${d.id}`
    }
    for (const r of rooms) {
      await tx`update rooms set plan_col = ${r.col}, plan_row = ${r.row}, plan_span = ${r.span} where id = ${r.id}`
    }
  })
  return c.json({ ok: true })
})

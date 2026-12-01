// Mitglieder verwalten:
//   node server/cli.ts list
//   node server/cli.ts add vorname.nachname@firma.de "Vorname Nachname"
//   node server/cli.ts remove vorname.nachname@firma.de
//   node server/cli.ts admin vorname.nachname@firma.de [off]   (Admin-Rechte geben/entziehen)
// In Docker:  docker compose exec app node server/cli.ts list
import { sql } from './db.ts'
import { migrate } from './migrate.ts'

const [command, emailArg, ...nameParts] = process.argv.slice(2)
const email = emailArg?.trim().toLowerCase()
const name = nameParts.join(' ').trim()

await migrate()

switch (command) {
  case 'list': {
    const members = await sql`select email, display_name, is_admin from members order by display_name`
    console.table(
      members.map((m) => ({ E_Mail: m.email, Name: m.display_name, Admin: m.is_admin ? 'ja' : '' })),
    )
    break
  }
  case 'add': {
    if (!email || !name) usage()
    await sql`
      insert into members (email, display_name) values (${email}, ${name})
      on conflict (email) do update set display_name = excluded.display_name`
    console.log(`Hinzugefügt: ${name} <${email}>`)
    break
  }
  case 'remove': {
    if (!email) usage()
    const deleted = await sql`delete from members where email = ${email} returning email`
    console.log(deleted.length ? `Entfernt: ${email} (inkl. Buchungen und Sitzungen)` : 'Nicht gefunden.')
    break
  }
  case 'admin': {
    if (!email) usage()
    const on = nameParts[0] !== 'off'
    const updated = await sql`update members set is_admin = ${on} where email = ${email} returning email`
    console.log(
      updated.length ? `${email}: Admin-Rechte ${on ? 'erteilt' : 'entzogen'}` : 'Nicht gefunden.',
    )
    break
  }
  default:
    usage()
}

await sql.end()

function usage(): never {
  console.log('Verwendung: node server/cli.ts list | add <email> "<Name>" | remove <email> | admin <email> [off]')
  process.exit(1)
}

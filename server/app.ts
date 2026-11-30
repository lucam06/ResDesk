// Die HTTP-App (ohne Serverstart) – so lässt sie sich auch in Tests direkt aufrufen.
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { admin } from './admin.ts'
import { auth } from './auth.ts'
import { bookings } from './bookings.ts'
import { config } from './config.ts'
import { describeDbError } from './db.ts'
import { me } from './me.ts'
import { series } from './series.ts'

export const app = new Hono()

app.route('/api/auth', auth)
app.route('/api/admin', admin)
app.route('/api', me)
app.route('/api', series)
app.route('/api', bookings)
app.all('/api/*', (c) => c.json({ error: 'Nicht gefunden.' }, 404))

app.onError((err, c) => {
  const message = describeDbError(err)
  if (message) return c.json({ error: message }, 409)
  console.error(err)
  return c.json({ error: 'Interner Fehler.' }, 500)
})

// In Produktion liefert der Server auch die fertige Vue-App aus (im Dev-Modus macht das Vite).
if (config.isProduction) {
  app.use('/*', serveStatic({ root: './dist' }))
  app.get('*', serveStatic({ path: './dist/index.html' }))
}

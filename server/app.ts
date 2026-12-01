// Die HTTP-App (ohne Serverstart) – so lässt sie sich auch in Tests direkt aufrufen.
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { secureHeaders } from 'hono/secure-headers'
import { admin } from './admin.ts'
import { auth } from './auth.ts'
import { bookings } from './bookings.ts'
import { checkin } from './checkin.ts'
import { config } from './config.ts'
import { describeDbError } from './db.ts'
import { events } from './events.ts'
import { me } from './me.ts'
import { CONTENT_SECURITY_POLICY, sameOrigin } from './security.ts'
import { series } from './series.ts'
import { watches } from './watches.ts'

export const app = new Hono()

// Sicherheits-Header für alle Antworten; die CSP nur, wo der Server die App selbst ausliefert
app.use(
  '*',
  secureHeaders({
    contentSecurityPolicy: config.isProduction ? CONTENT_SECURITY_POLICY : undefined,
  }),
)
app.use('/api/*', sameOrigin)

app.route('/api/auth', auth)
app.route('/api/admin', admin)
app.route('/api', events)
app.route('/api', me)
app.route('/api', series)
app.route('/api', watches)
app.route('/api', checkin)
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

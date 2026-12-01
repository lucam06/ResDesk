import { serve } from '@hono/node-server'
import { app } from './app.ts'
import { startCheckInJob } from './checkin.ts'
import { startCleanup } from './cleanup.ts'
import { config } from './config.ts'
import { migrate } from './migrate.ts'

await migrate()
startCleanup()
startCheckInJob()

serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.log(`ResDesk läuft auf http://localhost:${info.port}`)
})

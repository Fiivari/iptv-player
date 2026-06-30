// Must be the first import — loads .env into process.env before any other
// module (e.g. db/schema.ts, which reads DB_PATH at import time) runs.
import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { getDb } from './db/schema'
import playlistRouter from './routes/playlist'
import channelsRouter from './routes/channels'
import vodRouter from './routes/vod'
import seriesRouter from './routes/series'
import proxyRouter from './routes/proxy'
import { attachProfileIfPresent } from './middleware/identity'

// Keep the server alive — log crashes instead of exiting
process.on('uncaughtException', (err) => {
  console.error('[uncaughtException]', err)
})
process.on('unhandledRejection', (reason) => {
  console.error('[unhandledRejection]', reason)
})

const app = express()
const PORT = Number(process.env.PORT ?? 3001)

app.use(cors({ origin: 'http://localhost:3000', allowedHeaders: ['Content-Type', 'Authorization'] }))
app.use(express.json())
app.use(attachProfileIfPresent)

getDb()

app.use('/api', playlistRouter)
app.use('/api', channelsRouter)
app.use('/api', vodRouter)
app.use('/api', seriesRouter)
app.use('/proxy', proxyRouter)

app.get('/health', (_req, res) => res.json({ ok: true }))

// Global Express error handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[express error]', err)
  res.status(500).json({ error: err.message ?? 'Internal server error' })
})

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`)
})

export default app

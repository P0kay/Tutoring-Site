import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import next from 'next'
import { neon } from '@neondatabase/serverless'
import { Server } from 'socket.io'

const dev = process.argv.includes('--dev')
const hostname = process.env.HOSTNAME || '0.0.0.0'
const port = Number.parseInt(process.env.PORT || '3000', 10)
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const app = next({ dev, hostname, port })

function getSessionId(cookieHeader = '') {
  const cookie = cookieHeader
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('session='))

  if (!cookie) return null

  try {
    return decodeURIComponent(cookie.slice('session='.length))
  } catch {
    return null
  }
}

await app.prepare()

const sql = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null
const httpServer = createServer(app.getRequestHandler())
const io = new Server(httpServer)

io.use(async (socket, nextMiddleware) => {
  const sessionId = getSessionId(socket.handshake.headers.cookie)
  if (!sql || !sessionId || !uuidPattern.test(sessionId)) {
    nextMiddleware(new Error('Unauthorized'))
    return
  }

  try {
    const users = await sql.query(
      `
        SELECT u.uuid
        FROM sessions s
        JOIN users u ON u.uuid = s.user_uuid
        WHERE s.uuid = $1::uuid
          AND (s.expires_at IS NULL OR s.expires_at > NOW())
        LIMIT 1
      `,
      [sessionId]
    )

    if (!users.length) {
      nextMiddleware(new Error('Unauthorized'))
      return
    }

    socket.data.userUuid = users[0].uuid
    nextMiddleware()
  } catch (error) {
    console.error('Socket authentication failed', error)
    nextMiddleware(new Error('Authentication failed'))
  }
})

io.on('connection', (socket) => {
  const senderUuid = socket.data.userUuid
  socket.join(senderUuid)

  socket.on('chat:send', async (payload, acknowledge) => {
    const reply = typeof acknowledge === 'function' ? acknowledge : () => {}

    if (
      !payload ||
      typeof payload !== 'object' ||
      typeof payload.receiverUuid !== 'string' ||
      !uuidPattern.test(payload.receiverUuid) ||
      typeof payload.message !== 'string' ||
      !payload.message.trim() ||
      payload.message.trim().length > 5000 ||
      payload.receiverUuid === senderUuid
    ) {
      reply({ ok: false, error: 'A valid recipient and message are required.' })
      return
    }

    try {
      const messages = await sql.query(
        `
          INSERT INTO chat (uuid, sender_id, receiver_id, message)
          SELECT $1::uuid, $2::uuid, users.uuid, $4
          FROM users
          WHERE users.uuid = $3::uuid
            AND users.uuid <> $2::uuid
          RETURNING uuid, sender_id, receiver_id, message, created_at
        `,
        [randomUUID(), senderUuid, payload.receiverUuid, payload.message.trim()]
      )

      if (!messages.length) {
        reply({ ok: false, error: 'Recipient not found.' })
        return
      }

      const message = messages[0]
      io.to(senderUuid).to(payload.receiverUuid).emit('chat:message', message)
      reply({ ok: true, message })
    } catch (error) {
      console.error('Failed to send socket chat message', error)
      reply({ ok: false, error: 'Unable to send message. Please try again.' })
    }
  })
})

httpServer.listen(port, hostname, () => {
  console.log(`> Ready on http://${hostname}:${port}`)
})

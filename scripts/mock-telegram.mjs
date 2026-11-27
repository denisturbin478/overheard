// A small stand-in for the Telegram Bot API, for end-to-end tests of the bot
// without a real bot: the app is pointed at it with
//   ?tgtoken=TEST&tgapi=http://localhost:8787&tgcode=demo
//
//   node scripts/mock-telegram.mjs            # serves on :8787
//
// Test controls (not part of Telegram):
//   POST /_say   {"chat": 5, "name": "Alex", "text": "..."}            a text message to the bot
//   POST /_say   {"chat": 9, "name": "Léa", "voice": "demo/audio/x.wav"} a voice note (any local audio file)
//   POST /_say   {"chat": 5, "name": "Alex", "text": "...", "forwardFrom": "Léa"}
//   POST /_press {"chat": 5, "data": "allow:9"}                          an inline button press
//   GET  /_sent                                                          everything the bot sent, oldest first
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'

const PORT = Number(process.env.PORT ?? 8787)
const updates = []
const waiters = []
const sent = []
const files = new Map()
let updateId = 1000
let messageId = 1

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'content-type',
}

function push(update) {
  updates.push({ update_id: ++updateId, ...update })
  while (waiters.length) waiters.shift()()
}

function body(req) {
  return new Promise(resolve => {
    const chunks = []
    req.on('data', c => chunks.push(c))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
  })
}

function params(raw, type = '') {
  if (!raw) return {}
  if (type.includes('json')) return JSON.parse(raw)
  const out = {}
  for (const [k, v] of new URLSearchParams(raw)) {
    try {
      out[k] = JSON.parse(v)
    } catch {
      out[k] = v
    }
  }
  return out
}

const methods = {
  getMe: () => ({ id: 1, is_bot: true, first_name: 'Overheard', username: 'overheard_demo_bot' }),
  setMyCommands: () => true,
  async getUpdates({ offset = 0, timeout = 0 }) {
    const pending = () => updates.filter(u => u.update_id >= offset)
    if (!pending().length && timeout) {
      await new Promise(resolve => {
        const timer = setTimeout(resolve, Math.min(timeout, 25) * 1000)
        waiters.push(() => {
          clearTimeout(timer)
          resolve()
        })
      })
    }
    return pending()
  },
  sendMessage(p) {
    const message = { message_id: ++messageId, chat: { id: Number(p.chat_id), type: 'private' }, date: Math.floor(Date.now() / 1000), text: p.text }
    sent.push({ at: Date.now(), method: 'sendMessage', chat: Number(p.chat_id), message_id: message.message_id, html: p.text, buttons: p.reply_markup?.inline_keyboard ?? null })
    return message
  },
  editMessageText(p) {
    sent.push({ at: Date.now(), method: 'editMessageText', chat: Number(p.chat_id), message_id: Number(p.message_id), html: p.text })
    return true
  },
  answerCallbackQuery(p) {
    sent.push({ at: Date.now(), method: 'answerCallbackQuery', text: p.text ?? null })
    return true
  },
  getFile({ file_id }) {
    if (!files.has(file_id)) throw new Error('file not found')
    return { file_id, file_path: `voice/${file_id}` }
  },
}

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  const json = (code, data) => {
    res.writeHead(code, { 'content-type': 'application/json', ...cors })
    res.end(JSON.stringify(data))
  }
  if (req.method === 'OPTIONS') return json(204, {})
  try {
    if (url.pathname === '/_sent') return json(200, sent)
    if (url.pathname === '/_say') {
      const p = JSON.parse(await body(req))
      const message = {
        message_id: ++messageId,
        chat: { id: p.chat, type: 'private', first_name: p.name },
        from: { id: p.chat, first_name: p.name },
        date: Math.floor(Date.now() / 1000),
      }
      if (p.text) message.text = p.text
      if (p.voice) {
        const id = `v${messageId}`
        files.set(id, readFileSync(p.voice))
        message.voice = { file_id: id, duration: p.duration ?? 20, mime_type: 'audio/ogg' }
      }
      if (p.forwardFrom) message.forward_origin = { type: 'user', sender_user: { id: 777, first_name: p.forwardFrom } }
      push({ message })
      return json(200, { ok: true })
    }
    if (url.pathname === '/_press') {
      const p = JSON.parse(await body(req))
      const about = [...sent].reverse().find(s => s.method === 'sendMessage' && s.buttons?.flat().some(b => b.callback_data === p.data))
      push({
        callback_query: {
          id: String(Date.now()),
          from: { id: p.chat, first_name: p.name ?? 'Owner' },
          data: p.data,
          message: about ? { message_id: about.message_id, chat: { id: about.chat, type: 'private' }, date: 0 } : undefined,
        },
      })
      return json(200, { ok: true })
    }
    const file = /^\/file\/bot[^/]+\/voice\/(.+)$/.exec(url.pathname)
    if (file) {
      res.writeHead(200, { 'content-type': 'application/octet-stream', ...cors })
      return res.end(files.get(file[1]))
    }
    const call = /^\/bot([^/]+)\/(\w+)$/.exec(url.pathname)
    if (call) {
      if (call[1] === 'BAD') return json(401, { ok: false, error_code: 401, description: 'Unauthorized' })
      const fn = methods[call[2]]
      if (!fn) return json(404, { ok: false, error_code: 404, description: 'Not Found: method not found' })
      const p = { ...Object.fromEntries(url.searchParams), ...params(await body(req), req.headers['content-type']) }
      return json(200, { ok: true, result: await fn(p) })
    }
    json(404, { ok: false, error_code: 404, description: 'Not Found' })
  } catch (err) {
    json(400, { ok: false, error_code: 400, description: String(err.message ?? err) })
  }
}).listen(PORT, () => console.log(`mock Telegram Bot API on http://localhost:${PORT}`))

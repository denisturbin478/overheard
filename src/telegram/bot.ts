import type { BotApi, TgMessage, TgUpdate, TgUser } from './api'
import { TelegramError } from './api'

/*
 * The Overheard bot. It is the learner's own bot (created with @BotFather),
 * and this class is its whole backend: it runs inside the app on the phone
 * and long-polls Telegram while the app is open.
 *
 *   Glasses → Telegram   caught words and session recaps arrive in the chat;
 *                        a quick reply picked on the glasses is sent as a message
 *   Telegram → glasses   "word = meaning" adds to the notebook the glasses listen for;
 *                        messages and voice notes from approved partners are shown
 *                        on the glasses with the learner's words highlighted
 */

export interface Partner {
  name: string
  status: 'pending' | 'allowed' | 'blocked'
}

export interface BotState {
  token: string
  /** Custom API base, only used for tests against a mock. */
  base?: string
  username?: string
  /** One-time code that links the owner's chat: t.me/<bot>?start=<code>. */
  linkCode: string
  ownerChatId?: number
  ownerName?: string
  partners: Record<string, Partner>
  offset: number
}

export interface IncomingMessage {
  chatId: number
  /** Who is talking: the partner, or the original sender of a forwarded message. */
  from: string
  /** True when the owner sent it to themselves. */
  own: boolean
  /** A reply can reach the sender (not the case for forwarded messages). */
  canReply: boolean
  text?: string
  voice?: { fileId: string; duration: number }
}

/** What the bot needs from the app. Everything else is Telegram. */
export interface BotHost {
  /** Adds words to the notebook; returns how many were new. */
  addWords(words: { word: string; meaning: string }[]): number
  wordsSummary(): { total: number; learning: number; due: string[]; language: string }
  /** Recap of the current session as Telegram HTML. */
  recapHtml(): string
  /** A written message or voice note to show on the glasses. */
  deliver(message: IncomingMessage): void
  /** Undo for a caught word; true if it was removed. */
  removeCaught(lemma: string): boolean
  /** Called whenever the state changes, to persist it and refresh the page. */
  changed(state: BotState): void
}

export type BotStatus = 'off' | 'connecting' | 'waiting' | 'online' | 'error'

const esc = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)
const displayName = (u?: TgUser) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || 'Someone' : 'Someone')

/** Who originally wrote a forwarded message. */
function originName(origin: NonNullable<TgMessage['forward_origin']>): string {
  if (origin.sender_user) return displayName(origin.sender_user)
  return origin.sender_user_name ?? origin.chat?.title ?? 'Forwarded'
}

const HELP = [
  '<b>Overheard</b> is connected to your glasses.',
  '',
  '• Send <code>le quai = platform</code> (one per line) and your glasses start listening for it.',
  '• Words you catch on the glasses arrive here, with the sentence you heard.',
  '• Send or forward a message or a voice note: it shows on the glasses with your words highlighted.',
  '• Share this bot with a language partner: after you allow them, what they send reaches your glasses, and your one-tap replies reach them.',
  '',
  '/words  what your glasses are listening for',
  '/recap  the current session',
].join('\n')

/** "le quai = platform", "le quai — platform", "le quai: platform", "le quai - platform". */
export function parseWordLines(text: string): { word: string; meaning: string }[] {
  const out: { word: string; meaning: string }[] = []
  for (const line of text.split('\n')) {
    const m = /^\s*(?:[•*+-]\s+)?(.{1,60}?)\s*(?:=|—|–|\s-\s|:\s)\s*(.{1,200})\s*$/u.exec(line)
    if (!m) continue
    const word = m[1].trim()
    const meaning = m[2].trim()
    if (word && meaning && word.split(/\s+/).length <= 6) out.push({ word, meaning })
  }
  return out
}

export function newLinkCode(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789'
  let code = ''
  const bytes = new Uint8Array(8)
  crypto.getRandomValues(bytes)
  for (const b of bytes) code += alphabet[b % alphabet.length]
  return code
}

export class OverheardBot {
  status: BotStatus = 'off'
  error: string | null = null
  private running = false
  private abort: AbortController | null = null

  constructor(
    private api: BotApi,
    public state: BotState,
    private host: BotHost,
  ) {}

  get linkUrl(): string | null {
    return this.state.username ? `https://t.me/${this.state.username}?start=${this.state.linkCode}` : null
  }

  get linked(): boolean {
    return this.state.ownerChatId !== undefined
  }

  private setStatus(status: BotStatus, error: string | null = null) {
    this.status = status
    this.error = error
    this.host.changed(this.state)
  }

  /** Checks the token, then polls for updates until stop() is called. */
  async start(): Promise<void> {
    if (this.running) return
    this.running = true
    this.setStatus('connecting')
    try {
      const me = await this.api.getMe()
      this.state.username = me.username
      void this.api
        .setMyCommands([
          { command: 'words', description: 'What your glasses are listening for' },
          { command: 'recap', description: 'The current session' },
          { command: 'help', description: 'What this bot can do' },
        ])
        .catch(() => undefined)
    } catch (err) {
      this.running = false
      const unauthorized = err instanceof TelegramError && (err.code === 401 || err.code === 404)
      this.setStatus('error', unauthorized ? 'Telegram does not know this token. Copy it again from @BotFather.' : `Could not reach Telegram: ${(err as Error).message}`)
      return
    }
    this.setStatus(this.linked ? 'online' : 'waiting')
    let backoff = 1000
    while (this.running) {
      this.abort = new AbortController()
      try {
        const updates = await this.api.getUpdates(this.state.offset, 25, this.abort.signal)
        backoff = 1000
        for (const update of updates) {
          this.state.offset = update.update_id + 1
          try {
            await this.handle(update)
          } catch (err) {
            console.warn('[telegram] update failed', err)
          }
        }
        if (updates.length) this.host.changed(this.state)
        if (this.status === 'error') this.setStatus(this.linked ? 'online' : 'waiting')
      } catch (err) {
        if (!this.running) break
        if (err instanceof TelegramError && err.code === 409) {
          // Another copy of the app (or a webhook) is reading this bot's updates.
          this.setStatus('error', 'This bot is being used somewhere else. Close the other copy, or create a separate bot.')
        } else {
          this.setStatus('error', 'Lost the connection to Telegram. Retrying.')
        }
        await new Promise(r => setTimeout(r, backoff))
        backoff = Math.min(backoff * 2, 20000)
      }
    }
  }

  stop() {
    this.running = false
    this.abort?.abort()
    this.status = 'off'
  }

  // ---------- Telegram → app ----------

  async handle(update: TgUpdate): Promise<void> {
    if (update.callback_query) return this.onCallback(update.callback_query)
    const msg = update.message
    if (!msg || msg.chat.type === 'channel') return
    const chatId = msg.chat.id
    const text = (msg.text ?? msg.caption ?? '').trim()

    // Linking: only the link from the app, with its one-time code, makes a chat the owner.
    const start = /^\/start(?:@\w+)?(?:\s+(\S+))?$/.exec(text)
    if (start && !this.linked) {
      if (start[1] === this.state.linkCode && msg.chat.type === 'private') {
        this.state.ownerChatId = chatId
        this.state.ownerName = displayName(msg.from)
        this.setStatus('online')
        await this.api.sendMessage(chatId, HELP)
      } else {
        await this.api.sendMessage(chatId, 'To connect this bot, open the link shown in the Overheard app (Telegram card).')
      }
      return
    }

    if (chatId === this.state.ownerChatId) return this.onOwner(msg, text)
    return this.onPartner(msg, text)
  }

  private async onOwner(msg: TgMessage, text: string) {
    const chatId = msg.chat.id
    const command = /^\/(\w+)/.exec(text)?.[1]
    if (command === 'start' || command === 'help') {
      await this.api.sendMessage(chatId, HELP)
      return
    }
    if (command === 'words') {
      const s = this.host.wordsSummary()
      const due = s.due.length ? `\n\nDue today:\n${s.due.slice(0, 20).map(w => `• ${esc(w)}`).join('\n')}` : ''
      await this.api.sendMessage(chatId, `Your glasses are listening for <b>${s.total}</b> ${esc(s.language)} words (${s.learning} learning, ${s.due.length} due today).${due}`)
      return
    }
    if (command === 'recap') {
      await this.api.sendMessage(chatId, this.host.recapHtml())
      return
    }
    if (command === 'add') text = text.replace(/^\/add(?:@\w+)?\s*/, '')

    const voice = msg.voice ?? msg.audio
    if (voice) {
      const origin = msg.forward_origin
      const from = origin ? originName(origin) : 'Voice note'
      this.host.deliver({ chatId, from, own: !origin, canReply: !origin, voice: { fileId: voice.file_id, duration: voice.duration } })
      return
    }
    if (!text) return

    const words = parseWordLines(text)
    if (words.length && (command === 'add' || words.length === text.split('\n').filter(l => l.trim()).length)) {
      const added = this.host.addWords(words)
      const list = words.map(w => `• <b>${esc(w.word)}</b>  ${esc(w.meaning)}`).join('\n')
      await this.api.sendMessage(
        chatId,
        added
          ? `${list}\n\n${added === 1 ? 'Added. Your glasses are listening for it.' : `Added ${added}. Your glasses are listening for them.`}`
          : `${list}\n\nAlready in your notebook.`,
      )
      return
    }
    if (command) {
      await this.api.sendMessage(chatId, HELP)
      return
    }
    // Anything else is something to read: it goes to the glasses.
    const origin = msg.forward_origin
    const from = origin ? originName(origin) : (this.state.ownerName ?? 'You')
    this.host.deliver({ chatId, from, own: !origin, canReply: !origin, text })
  }

  private async onPartner(msg: TgMessage, text: string) {
    const chatId = msg.chat.id
    const key = String(chatId)
    const name = msg.chat.type === 'private' ? displayName(msg.from) : `${displayName(msg.from)} · ${msg.chat.title ?? 'group'}`
    const partner = this.state.partners[key]
    if (!this.linked) return
    if (partner?.status === 'blocked') return
    if (!partner) {
      // Nobody reaches the glasses without the owner's yes.
      this.state.partners[key] = { name, status: 'pending' }
      this.host.changed(this.state)
      await this.api.sendMessage(chatId, `This is ${esc(this.state.ownerName ?? 'someone')}'s glasses bot. I asked them to let your messages through.`)
      await this.api.sendMessage(this.state.ownerChatId!, `<b>${esc(name)}</b> wants to send messages to your glasses.`, {
        reply_markup: {
          inline_keyboard: [
            [
              { text: 'Allow', callback_data: `allow:${key}` },
              { text: 'Block', callback_data: `block:${key}` },
            ],
          ],
        },
      })
      return
    }
    if (partner.status !== 'allowed') return
    if (/^\/start/.test(text)) return
    const voice = msg.voice ?? msg.audio
    if (voice) this.host.deliver({ chatId, from: displayName(msg.from), own: false, canReply: true, voice: { fileId: voice.file_id, duration: voice.duration } })
    else if (text) this.host.deliver({ chatId, from: displayName(msg.from), own: false, canReply: true, text })
  }

  private async onCallback(q: NonNullable<TgUpdate['callback_query']>) {
    const [action, arg] = (q.data ?? '').split(/:(.*)/s)
    const fromOwner = q.from.id === this.state.ownerChatId
    if (!fromOwner) {
      await this.api.answerCallbackQuery(q.id)
      return
    }
    if ((action === 'allow' || action === 'block') && this.state.partners[arg]) {
      const partner = this.state.partners[arg]
      partner.status = action === 'allow' ? 'allowed' : 'blocked'
      this.host.changed(this.state)
      await this.api.answerCallbackQuery(q.id, action === 'allow' ? 'Allowed' : 'Blocked')
      if (q.message) {
        await this.api.editMessageText(
          q.message.chat.id,
          q.message.message_id,
          action === 'allow' ? `<b>${esc(partner.name)}</b> can now reach your glasses.` : `<b>${esc(partner.name)}</b> is blocked.`,
        )
      }
      if (action === 'allow') await this.api.sendMessage(Number(arg), 'You are in. Messages and voice notes you send here will show on their glasses.')
      return
    }
    if (action === 'rm') {
      const removed = this.host.removeCaught(arg)
      await this.api.answerCallbackQuery(q.id, removed ? 'Removed' : 'Already gone')
      if (q.message && removed) await this.api.editMessageText(q.message.chat.id, q.message.message_id, `<s>${esc(arg)}</s>  removed`)
      return
    }
    await this.api.answerCallbackQuery(q.id)
  }

  // ---------- app → Telegram ----------

  /** A word caught on the glasses lands in the chat, with the sentence it came from. */
  async sendCaught(word: { lemma: string; meaning?: string; sentence: string }): Promise<void> {
    if (!this.linked) return
    const meaning = word.meaning ? `  ${esc(word.meaning)}` : ''
    await this.api.sendMessage(this.state.ownerChatId!, `＋ <b>${esc(word.lemma)}</b>${meaning}\n<i>“…${esc(word.sentence)}…”</i>\n\nCaught on your glasses.`, {
      reply_markup: { inline_keyboard: [[{ text: 'Remove', callback_data: `rm:${word.lemma}`.slice(0, 64) }]] },
    })
  }

  async sendRecap(): Promise<void> {
    if (!this.linked) return
    await this.api.sendMessage(this.state.ownerChatId!, this.host.recapHtml())
  }

  /** A quick reply picked on the glasses. */
  async sendReply(chatId: number, text: string): Promise<void> {
    await this.api.sendMessage(chatId, esc(text))
  }

  /** What was said in a voice note, with the learner's words highlighted. */
  async sendTranscript(from: string, html: string, summary: string): Promise<void> {
    if (!this.linked) return
    await this.api.sendMessage(this.state.ownerChatId!, `🎧 <b>${esc(from)}</b>\n${html}\n\n${summary}`)
  }

  async sendToOwner(html: string): Promise<void> {
    if (this.linked) await this.api.sendMessage(this.state.ownerChatId!, html)
  }
}

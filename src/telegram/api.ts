/*
 * A minimal Telegram Bot API client for the browser. The app talks to
 * Telegram directly from the phone: no server of ours sits in between.
 * Requests are form-encoded POSTs, which browsers send without a CORS
 * preflight.
 */

export interface TgUser {
  id: number
  is_bot?: boolean
  first_name: string
  last_name?: string
  username?: string
}

export interface TgChat {
  id: number
  type: 'private' | 'group' | 'supergroup' | 'channel'
  title?: string
  first_name?: string
  username?: string
}

export interface TgVoice {
  file_id: string
  duration: number
  mime_type?: string
  file_size?: number
}

export interface TgMessage {
  message_id: number
  from?: TgUser
  chat: TgChat
  date: number
  text?: string
  caption?: string
  voice?: TgVoice
  audio?: TgVoice
  forward_origin?: { type: string; sender_user?: TgUser; sender_user_name?: string; chat?: TgChat }
}

export interface TgCallbackQuery {
  id: string
  from: TgUser
  message?: TgMessage
  data?: string
}

export interface TgUpdate {
  update_id: number
  message?: TgMessage
  callback_query?: TgCallbackQuery
}

export interface TgInlineButton {
  text: string
  callback_data?: string
  url?: string
}

export interface SendOptions {
  reply_markup?: { inline_keyboard: TgInlineButton[][] }
  reply_to_message_id?: number
  disable_notification?: boolean
}

export class TelegramError extends Error {
  constructor(
    message: string,
    readonly code: number,
  ) {
    super(message)
  }
}

export interface BotApi {
  getMe(): Promise<TgUser>
  getUpdates(offset: number, timeoutSec: number, signal?: AbortSignal): Promise<TgUpdate[]>
  sendMessage(chatId: number, html: string, options?: SendOptions): Promise<TgMessage>
  answerCallbackQuery(id: string, text?: string): Promise<boolean>
  editMessageText(chatId: number, messageId: number, html: string): Promise<unknown>
  setMyCommands(commands: { command: string; description: string }[]): Promise<boolean>
  /** Downloads a file (a voice note) the bot received. */
  downloadFile(fileId: string): Promise<ArrayBuffer>
}

export const TELEGRAM_API = 'https://api.telegram.org'

export class TelegramApi implements BotApi {
  constructor(
    private token: string,
    private base = TELEGRAM_API,
  ) {}

  private async call<T>(method: string, params: Record<string, unknown> = {}, signal?: AbortSignal): Promise<T> {
    const body = new URLSearchParams()
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined) continue
      body.set(key, typeof value === 'string' ? value : JSON.stringify(value))
    }
    const res = await fetch(`${this.base}/bot${this.token}/${method}`, { method: 'POST', body, signal })
    const json = (await res.json()) as { ok: boolean; result?: T; description?: string; error_code?: number }
    if (!json.ok) throw new TelegramError(json.description ?? `Telegram error ${res.status}`, json.error_code ?? res.status)
    return json.result as T
  }

  getMe() {
    return this.call<TgUser>('getMe')
  }

  getUpdates(offset: number, timeoutSec: number, signal?: AbortSignal) {
    return this.call<TgUpdate[]>('getUpdates', { offset, timeout: timeoutSec, allowed_updates: ['message', 'callback_query'] }, signal)
  }

  sendMessage(chatId: number, html: string, options: SendOptions = {}) {
    return this.call<TgMessage>('sendMessage', {
      chat_id: chatId,
      text: html,
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      ...options,
    })
  }

  answerCallbackQuery(id: string, text?: string) {
    return this.call<boolean>('answerCallbackQuery', { callback_query_id: id, text })
  }

  editMessageText(chatId: number, messageId: number, html: string) {
    return this.call('editMessageText', { chat_id: chatId, message_id: messageId, text: html, parse_mode: 'HTML' })
  }

  setMyCommands(commands: { command: string; description: string }[]) {
    return this.call<boolean>('setMyCommands', { commands })
  }

  async downloadFile(fileId: string): Promise<ArrayBuffer> {
    const file = await this.call<{ file_path?: string }>('getFile', { file_id: fileId })
    if (!file.file_path) throw new TelegramError('File is not available', 404)
    const res = await fetch(`${this.base}/file/bot${this.token}/${file.file_path}`)
    if (!res.ok) throw new TelegramError(`File download failed (${res.status})`, res.status)
    return res.arrayBuffer()
  }
}

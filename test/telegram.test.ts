import { describe, expect, it } from 'vitest'
import { highlightForTelegram } from '../src/app/highlight'
import { demoFr } from '../src/data/demo-fr'
import type { BotApi, TgMessage, TgUpdate } from '../src/telegram/api'
import { OverheardBot, parseWordLines, type BotHost, type BotState, type IncomingMessage } from '../src/telegram/bot'
import { VocabIndex } from '../src/vocab/index'

function setup() {
  const sent: { chatId: number; html: string; buttons?: string[] }[] = []
  const edits: string[] = []
  const delivered: IncomingMessage[] = []
  const added: { word: string; meaning: string }[] = []
  let id = 100
  const api: BotApi = {
    getMe: async () => ({ id: 1, first_name: 'Overheard', username: 'my_overheard_bot' }),
    getUpdates: async () => [],
    sendMessage: async (chatId, html, options) => {
      sent.push({ chatId, html, buttons: options?.reply_markup?.inline_keyboard.flat().map(b => b.callback_data ?? '') })
      return { message_id: ++id, chat: { id: chatId, type: 'private' }, date: 0 } as TgMessage
    },
    answerCallbackQuery: async () => true,
    editMessageText: async (_c, _m, html) => {
      edits.push(html)
    },
    setMyCommands: async () => true,
    downloadFile: async () => new ArrayBuffer(0),
  }
  const host: BotHost = {
    addWords: words => {
      added.push(...words)
      return words.length
    },
    wordsSummary: () => ({ total: 45, learning: 16, due: ['le quai', 'manquer'], language: 'French' }),
    recapHtml: () => '<b>Session recap</b>',
    deliver: m => delivered.push(m),
    removeCaught: () => true,
    changed: () => undefined,
  }
  const state: BotState = { token: 't', linkCode: 'secret42', partners: {}, offset: 0 }
  const bot = new OverheardBot(api, state, host)
  let uid = 0
  const message = (chatId: number, name: string, extra: Partial<TgMessage>): TgUpdate => ({
    update_id: ++uid,
    message: { message_id: uid, chat: { id: chatId, type: 'private' }, from: { id: chatId, first_name: name }, date: 0, ...extra },
  })
  return { bot, state, sent, edits, delivered, added, message }
}

describe('word lines', () => {
  it('accepts the separators people type on a phone', () => {
    expect(parseWordLines('le quai = platform\nla grève — strike\n• se débrouiller: to manage\nrater - to miss')).toEqual([
      { word: 'le quai', meaning: 'platform' },
      { word: 'la grève', meaning: 'strike' },
      { word: 'se débrouiller', meaning: 'to manage' },
      { word: 'rater', meaning: 'to miss' },
    ])
    expect(parseWordLines('On se retrouve à la gare ?')).toEqual([])
  })
})

describe('linking', () => {
  it('only the link with the one-time code makes a chat the owner', async () => {
    const { bot, state, sent, message } = setup()
    await bot.handle(message(7, 'Stranger', { text: '/start' }))
    expect(state.ownerChatId).toBeUndefined()
    expect(sent[0].html).toContain('open the link')
    await bot.handle(message(7, 'Stranger', { text: '/start wrong' }))
    expect(state.ownerChatId).toBeUndefined()
    await bot.handle(message(5, 'Alex', { text: '/start secret42' }))
    expect(state.ownerChatId).toBe(5)
    expect(state.ownerName).toBe('Alex')
  })
})

describe('owner chat', () => {
  it('adds words, lists them, and sends other text to the glasses', async () => {
    const { bot, sent, added, delivered, message } = setup()
    await bot.handle(message(5, 'Alex', { text: '/start secret42' }))
    await bot.handle(message(5, 'Alex', { text: 'la grève = strike\nle contrôleur = ticket inspector' }))
    expect(added.map(w => w.word)).toEqual(['la grève', 'le contrôleur'])
    expect(sent.at(-1)!.html).toContain('Your glasses are listening for them')
    await bot.handle(message(5, 'Alex', { text: '/words' }))
    expect(sent.at(-1)!.html).toContain('<b>45</b> French words')
    await bot.handle(message(5, 'Alex', { text: 'On se retrouve à la gare ?' }))
    expect(delivered.at(-1)).toMatchObject({ chatId: 5, own: true, text: 'On se retrouve à la gare ?' })
    await bot.handle(message(5, 'Alex', { voice: { file_id: 'v1', duration: 12 }, forward_origin: { type: 'user', sender_user: { id: 9, first_name: 'Léa' } } }))
    expect(delivered.at(-1)).toMatchObject({ from: 'Léa', own: false, voice: { fileId: 'v1', duration: 12 } })
  })

  it('sends caught words with an undo button', async () => {
    const { bot, sent, edits, message } = setup()
    await bot.handle(message(5, 'Alex', { text: '/start secret42' }))
    await bot.sendCaught({ lemma: 'grève', meaning: 'strike (walkout)', sentence: 'il y a peut être une grève des contrôleurs' })
    expect(sent.at(-1)!.html).toContain('<b>grève</b>')
    expect(sent.at(-1)!.buttons).toEqual(['rm:grève'])
    await bot.handle({ update_id: 99, callback_query: { id: 'q', from: { id: 5, first_name: 'Alex' }, data: 'rm:grève', message: { message_id: 3, chat: { id: 5, type: 'private' }, date: 0 } } })
    expect(edits.at(-1)).toContain('removed')
  })
})

describe('partners', () => {
  it('reach the glasses only after the owner allows them', async () => {
    const { bot, state, sent, delivered, message } = setup()
    await bot.handle(message(5, 'Alex', { text: '/start secret42' }))
    await bot.handle(message(9, 'Léa', { text: 'Salut ! Tu viens samedi ?' }))
    expect(delivered).toHaveLength(0)
    expect(state.partners['9'].status).toBe('pending')
    expect(sent.at(-1)).toMatchObject({ chatId: 5, buttons: ['allow:9', 'block:9'] })
    // Someone else pressing the button changes nothing.
    await bot.handle({ update_id: 50, callback_query: { id: 'q', from: { id: 9, first_name: 'Léa' }, data: 'allow:9' } })
    expect(state.partners['9'].status).toBe('pending')
    await bot.handle({ update_id: 51, callback_query: { id: 'q', from: { id: 5, first_name: 'Alex' }, data: 'allow:9' } })
    expect(state.partners['9'].status).toBe('allowed')
    await bot.handle(message(9, 'Léa', { text: 'Tu vas manquer le train !' }))
    expect(delivered.at(-1)).toMatchObject({ chatId: 9, from: 'Léa', own: false, text: 'Tu vas manquer le train !' })
    await bot.sendReply(9, "D'accord, merci !")
    expect(sent.at(-1)).toMatchObject({ chatId: 9, html: "D'accord, merci !" })
  })
})

describe('highlighting written messages', () => {
  const idx = new VocabIndex(demoFr.vocab, 'fr')
  it('keeps punctuation and marks saved words', () => {
    const text = "Dépêche-toi, tu vas manquer le train ! D'ailleurs, on se retrouve au guichet."
    expect(highlightForTelegram(text, idx)).toContain('<u><b>manquer</b></u>')
    expect(highlightForTelegram('a < b', idx)).toBe('a &lt; b')
  })
})

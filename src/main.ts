import { OsEventTypeList, waitForEvenAppBridge, type EvenAppBridge, type EvenHubEvent } from '@evenrealities/even_hub_sdk'
import { escapeHtml, highlightForTelegram } from './app/highlight'
import { Session, joinTokens, type CaughtWord, type PopEvent } from './app/session'
import { Store } from './app/store'
import { caughtToWorden, parseWordenExport } from './app/worden'
import { demoEn } from './data/demo-en'
import { demoFr } from './data/demo-fr'
import type { DemoPack } from './data/types'
import { BridgeSink, Hud, MENU, SlowSink, type HudSink, type LiveState } from './glasses/hud'
import { PreviewSink } from './glasses/preview'
import { mountPhone, type PhoneView, type StatusKind } from './phone/ui'
import { streamClip, wavToPcm16, type ClipPlayback } from './speech/clip'
import { startBrowserMic } from './speech/mic'
import { replayTranscript } from './speech/replay'
import { Spectrum } from './speech/spectrum'
import { VoskEngine, pcmLevel } from './speech/vosk'
import { TELEGRAM_API, TelegramApi } from './telegram/api'
import { decodeToPcm16 } from './telegram/audio'
import { OverheardBot, newLinkCode, type BotState, type IncomingMessage } from './telegram/bot'
import type { CatchCandidate } from './vocab/catch'
import { Lexicon, VocabIndex } from './vocab/index'
import type { Lang, VocabEntry } from './vocab/types'

/** The page is served from the developer's own machine (tests, the simulator, the capture script). */
const LOCAL_DEV = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)

type Mode = 'captions' | 'focus'
interface Settings {
  lang: Lang
  mode: Mode
  vocabSource: 'demo' | 'mine'
}

const PACKS: Record<Lang, DemoPack> = { fr: demoFr, en: demoEn }
const LANG_LABEL: Record<Lang, string> = { fr: 'FR', en: 'EN' }
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms))

// ---------- state ----------

let bridge: EvenAppBridge | null = null
/** True inside the Even App (or its simulator); false in a plain browser, where the display is previewed on the page. */
let hosted = false
let stopBrowserMic: (() => void) | null = null
let demoAudio: HTMLAudioElement | null = null
let hud: Hud | null = null
const spectrum = new Spectrum()
let store = new Store(null)
let settings: Settings = { lang: 'fr', mode: 'captions', vocabSource: 'demo' }
let myWords: Record<Lang, VocabEntry[]> = { fr: [], en: [] }
let extraWords: Record<Lang, VocabEntry[]> = { fr: [], en: [] }
let caught: CaughtWord[] = []
let session: Session
let status: { kind: StatusKind; text: string } = { kind: 'loading', text: 'Starting…' }
let loadProgress: number | null = null
let modelReady = false
let modelFailed = false
let micOn = false
let demo: ClipPlayback | null = null
let demoProgress = 0
let catchList: CatchCandidate[] | null = null
let lastPopWord: string | null = null
let paused = false
/** No new pop before this time (keeps the "saved" confirmation readable). */
let holdPopsUntil = 0

const engine = new VoskEngine({
  onPartial: text => onSpeech(session.onPartial(text)),
  onFinal: (text, words) => {
    console.log('[overheard:final]', text)
    onSpeech(session.onFinal(text, words))
  },
})

/**
 * Every audio frame, from the glasses mic or a demo clip, goes through here.
 * A pause of about half a second after speech closes the sentence, so results
 * arrive sentence by sentence even when the recognizer would keep waiting.
 */
let voiced = false
let silentMs = 0
function onAudio(frame: Uint8Array) {
  spectrum.push(frame)
  engine.feedPcm16(frame)
  if (pcmLevel(frame) > 0.06) {
    voiced = true
    silentMs = 0
  } else if (voiced) {
    silentMs += frame.byteLength / 32
    if (silentMs >= 520) {
      voiced = false
      engine.flush()
    }
  }
}

// ---------- vocabulary ----------

function activeVocab(lang: Lang): VocabEntry[] {
  const base = settings.vocabSource === 'mine' && myWords[lang].length ? myWords[lang] : PACKS[lang].vocab
  // Words sent through the Telegram bot are always listened for.
  return [...base, ...extraWords[lang]]
}

function newSession() {
  const lang = settings.lang
  session = new Session(new VocabIndex(activeVocab(lang), lang), new Lexicon(PACKS[lang].lexicon, lang))
  lastPopWord = null
}

// ---------- rendering ----------

let phoneRender: (v: PhoneView) => void = () => undefined
let renderQueued = false

function render() {
  if (renderQueued) return
  renderQueued = true
  requestAnimationFrame(() => {
    renderQueued = false
    phoneRender(view())
    syncHud()
  })
}

function view(): PhoneView {
  const counts = { due: 0, learning: 0, known: 0 }
  for (const e of session.index.entries.values()) counts[e.status]++
  const heard = [...session.heard.entries()]
    .map(([id, count]) => {
      const e = session.index.entries.get(id)!
      return { word: e.word, meaning: e.meaning, count, status: e.status }
    })
    .sort((a, b) => (a.status === 'known' ? 1 : 0) - (b.status === 'known' ? 1 : 0) || b.count - a.count)
  return {
    status,
    lang: settings.lang,
    mode: settings.mode,
    vocabSource: settings.vocabSource,
    hasGlasses: hosted && !!hud,
    preview: !hosted && new URLSearchParams(location.search).get('preview') !== '0',
    modelReady,
    listening: micOn,
    demoPlaying: !!demo,
    demoProgress,
    loadProgress,
    pieces: session.captionPieces(60),
    stats: session.stats(),
    heard,
    caught,
    catchList,
    notebook: {
      ...counts,
      total: session.index.size,
      name: settings.vocabSource === 'mine' && myWords[settings.lang].length ? 'My Worden words' : PACKS[settings.lang].collection,
    },
    mineCount: myWords[settings.lang].length,
    lastPopWord,
    telegram: {
      status: bot?.status ?? 'off',
      error: bot?.error ?? null,
      username: bot?.state.username,
      linkUrl: bot?.linkUrl ?? null,
      owner: bot?.state.ownerName,
      partners: Object.values(bot?.state.partners ?? {}),
      last: telegramLog,
    },
  }
}

function liveState(): LiveState {
  if (loadProgress !== null) return 'loading'
  if (demo) return voiceNote ? 'voice' : 'demo'
  if (micOn) return 'live'
  return paused ? 'paused' : 'idle'
}

function captionText(): string {
  if (!hud || hud.screen !== 'live') return screenCaption
  if (messageCaption && Date.now() < messageCaption.until) return messageCaption.text
  if (settings.mode === 'focus') return ' '
  // Dot-matrix captions are paged like a book (text that is on the display never moves);
  // the system text container wraps on its own, so it gets the last few sentences.
  const text = hud.matrix ? session.captionPage(t => hud!.captionFits(t)) : session.captionText(150)
  if (text) return text
  // Nothing said yet: an empty display. The voice square shows that it is listening.
  return ' '
}

/** Caption shown on the catch and recap screens. */
let screenCaption = ' '

/** Pushes the current state to the glasses; the HUD decides what needs redrawing. */
function syncHud() {
  if (!hud) return
  const s = session.stats()
  hud.setStatus(LANG_LABEL[settings.lang], liveState(), loadProgress)
  hud.setStats(s.understoodPct, s.wordsHeard, caught.filter(c => c.lang === settings.lang).length)
  hud.setCaption(captionText())
}

// ---------- pops ----------

const popQueue: PopEvent[] = []
let popping = false

function onSpeech(pops: PopEvent[]) {
  if (pops.length) {
    popQueue.push(...pops)
    // Never fall behind the conversation: drop the oldest plain pops, keep reviews.
    while (popQueue.length > 3) {
      const i = popQueue.findIndex(p => !p.review)
      popQueue.splice(i >= 0 ? i : 0, 1)
    }
    lastPopWord = pops[pops.length - 1].entry.word
    void drainPops()
  }
  render()
}

async function drainPops() {
  if (popping) return
  popping = true
  try {
    while (popQueue.length) {
      if (Date.now() < holdPopsUntil) await sleep(holdPopsUntil - Date.now())
      // A word heard while the catch list is open waits for the live screen.
      if (hud && hud.screen === 'catch') {
        await sleep(150)
        continue
      }
      const p = popQueue.shift()!
      if (!hud || hud.screen !== 'live') continue
      console.log('[overheard:pop]', p.review ? 'due' : 'learning', displayWord(p.entry.word))
      hud.showPop({
        word: displayWord(p.entry.word),
        meaning: shortMeaning(p.entry.meaning),
        kind: p.review ? 'due' : 'learning',
        count: p.count,
      })
      // Long enough to read, shorter when more words are waiting.
      await sleep(popQueue.length ? 1500 : 2600)
    }
    hud?.dismissPop()
  } finally {
    popping = false
  }
}

/** First sense of a meaning, short enough for the glasses: no brackets, one clause. */
function shortMeaning(m: string, max = 44): string {
  let out = m.replace(/\s*[[(][^\])]*[\])]/g, '').trim()
  const cut = out.search(/\.\s|;|\n/)
  // "to hurry. Also: ..." is cut at the full stop; "m. r." style abbreviations are not.
  if (cut >= 12) out = out.slice(0, cut)
  out = out.replace(/[,;\s]+$/, '')
  if (!out) out = m.trim()
  return out.length > max ? out.slice(0, max - 1).trimEnd() + '…' : out
}

/** "le quai" shows as "quai", "reach out to" stays as saved. */
function displayWord(w: string): string {
  return w.replace(/^(le|la|les|un|une|the|to)\s+/i, '').replace(/^l'/i, '')
}

// ---------- audio sources ----------

/** Loads the speech model for the current language once; concurrent callers share the same load. */
let modelLoading: { lang: Lang; promise: Promise<boolean> } | null = null
function ensureModel(): Promise<boolean> {
  if (engine.ready && engine.lang === settings.lang) return Promise.resolve(true)
  if (modelFailed) return Promise.resolve(false)
  if (modelLoading?.lang === settings.lang) return modelLoading.promise
  const lang = settings.lang
  modelReady = false
  loadProgress = 0
  setStatus('loading', 'Loading model')
  const promise = (async () => {
    try {
      await engine.load(lang, p => {
        loadProgress = p
        render()
      })
      modelReady = true
      loadProgress = null
      setStatus('ready', 'Ready')
      return true
    } catch (err) {
      console.error('[overheard] model failed', err)
      modelFailed = true
      loadProgress = null
      setStatus('error', 'Speech model unavailable: demo uses transcript replay')
      return false
    } finally {
      modelLoading = null
    }
  })()
  modelLoading = { lang, promise }
  return promise
}

function setStatus(kind: StatusKind, text: string) {
  status = { kind, text }
  render()
}

async function startMic() {
  stopDemo()
  if (!(await ensureModel())) return
  if (hosted && bridge) {
    micOn = !!(await bridge.audioControl(true))
  } else {
    // In a browser the device microphone stands in for the glasses.
    try {
      stopBrowserMic?.()
      stopBrowserMic = await startBrowserMic(onAudio)
      micOn = true
    } catch {
      micOn = false
    }
  }
  paused = false
  if (micOn) console.log('[overheard:listening]')
  setStatus(micOn ? 'listening' : 'error', micOn ? 'Listening' : 'No microphone')
}

async function stopMic() {
  if (hosted && bridge && micOn) await bridge.audioControl(false)
  stopBrowserMic?.()
  stopBrowserMic = null
  micOn = false
}

async function playDemo() {
  await stopMic()
  stopDemo()
  const pack = PACKS[settings.lang]
  const haveModel = await ensureModel()
  demoProgress = 0
  setStatus('demo', 'Demo clip')
  if (haveModel) {
    const clipUrl = new URL(pack.clip.audio, document.baseURI).href
    const res = await fetch(clipUrl)
    const pcm = wavToPcm16(await res.arrayBuffer())
    if (!hosted) {
      // In a browser there is no room to listen to: play the clip out loud.
      demoAudio = new Audio(clipUrl)
      void demoAudio.play().catch(() => undefined)
    }
    const playback = streamClip(
      pcm,
      frame => onAudio(frame),
      p => {
        demoProgress = p
        render()
      },
    )
    demo = playback
    console.log('[overheard:clip-start]', pack.clip.id)
    await playback.done
    console.log('[overheard:clip-end]', pack.clip.id)
    engine.flush()
  } else {
    const playback = replayTranscript(pack.clip.text, 44, {
      onPartial: t => onSpeech(session.onPartial(t)),
      onFinal: t => onSpeech(session.onFinal(t)),
    })
    demo = playback
    await playback.done
  }
  if (demo) {
    demo = null
    setStatus('ready', 'Demo finished')
  }
}

function stopDemo() {
  demoAudio?.pause()
  demoAudio = null
  if (demo) {
    demo.stop()
    demo = null
  }
}

async function stopAll() {
  stopDemo()
  await stopMic()
  paused = true
  setStatus('paused', 'Paused')
}

// ---------- Telegram ----------

/*
 * The learner's own Telegram bot, run from this page (see telegram/bot.ts).
 * Caught words and recaps go to the chat; words, messages and voice notes
 * come from it.
 */
let bot: OverheardBot | null = null
let botApi: TelegramApi | null = null
let messageCaption: { text: string; until: number } | null = null
let replyTarget: { chatId: number; name: string; until: number; question: boolean } | null = null
let replyList: string[] | null = null
let voiceNote: string | null = null
let telegramLog: string | null = null

const QUICK_REPLIES: Record<Lang, { answer: string[]; other: string[] }> = {
  fr: { answer: ['Oui, bien sûr !', 'Non, désolé.', 'Je te dis ça plus tard.'], other: ["D'accord, merci !", 'Super, à bientôt !', 'Tu peux répéter ?'] },
  en: { answer: ['Yes, sure!', 'No, sorry.', 'Let me get back to you.'], other: ['Got it, thanks!', 'Sounds good!', 'Can you say that again?'] },
}

function recapHtml(): string {
  const s = session.stats()
  const heard = [...session.heard.keys()]
    .map(id => session.index.entries.get(id)!)
    .filter(e => e.status !== 'known')
    .map(e => displayWord(e.word))
  const mine = caught.filter(c => c.lang === settings.lang).map(c => c.lemma)
  return [
    `<b>Session recap</b>  ${fmtTime(s.seconds)}`,
    `Understood: about ${s.understoodPct}%`,
    `Your words heard: ${s.wordsHeard}${heard.length ? ` (${escapeHtml(heard.slice(0, 8).join(', '))})` : ''}`,
    `Reviews done in real speech: ${s.reviews}`,
    `Caught: ${mine.length ? escapeHtml(mine.join(', ')) : 'nothing new'}`,
  ].join('\n')
}

function addTelegramWords(words: { word: string; meaning: string }[]): number {
  const lang = settings.lang
  let added = 0
  for (const w of words) {
    // Already listened for, in any form?
    const probe = session.index.match(w.word.toLowerCase().replace(/[’‘]/g, "'").split(/\s+/))
    if (probe.length && session.index.entries.get(probe[0].entryId)!.word.toLowerCase().includes(w.word.toLowerCase().replace(/^(le|la|les|un|une|the|to)\s+/, ''))) continue
    extraWords[lang].push({ id: `tg-${lang}-${Date.now()}-${added}`, word: w.word, meaning: w.meaning, lang, status: 'learning', collection: 'Telegram' })
    added++
  }
  if (added) {
    store.set('extrawords', extraWords, { bridge: false })
    session.index = new VocabIndex(activeVocab(lang), lang)
    render()
  }
  return added
}

function deliverFromTelegram(m: IncomingMessage) {
  if (m.voice) void playVoiceNote(m)
  else if (m.text) {
    telegramLog = `${m.from}: ${m.text}`
    // The message as it was written. The words being learned light up in the card below, not in the text.
    messageCaption = { text: `${m.from}:\n${m.text}`.slice(0, 230), until: Date.now() + 15000 }
    onSpeech(session.onFinal(m.text))
    if (m.canReply) offerReply(m.chatId, m.from, /\?/.test(m.text))
  }
}

function offerReply(chatId: number, name: string, question: boolean) {
  replyTarget = { chatId, name, until: Date.now() + 25000, question }
  hud?.showReplyHint(name, 25000)
  render()
}

/** A voice note is played to the recognizer like live speech; its transcript goes back to the chat. */
async function playVoiceNote(m: IncomingMessage) {
  if (!botApi || !bot || !m.voice) return
  const wasListening = micOn
  try {
    const pcm = await decodeToPcm16(await botApi.downloadFile(m.voice.fileId))
    await stopMic()
    stopDemo()
    if (!(await ensureModel())) throw new Error('the speech model is not loaded')
    const firstUtterance = session.finals.length
    const heardBefore = new Map(session.heard)
    voiceNote = m.from
    telegramLog = `${m.from}: voice note`
    messageCaption = { text: `${m.from}:`, until: Date.now() + 2500 }
    demoProgress = 0
    setStatus('demo', `Voice note · ${m.from}`)
    console.log('[overheard:voice-start]', m.from)
    const playback = streamClip(pcm, onAudio, p => {
      demoProgress = p
      render()
    })
    demo = playback
    await playback.done
    engine.flush()
    await sleep(1200)
    if (demo === playback) demo = null
    voiceNote = null
    const said = session.finals.slice(firstUtterance).map(u => joinTokens(u.tokens))
    const words = [...session.heard.entries()].filter(([id, n]) => n > (heardBefore.get(id) ?? 0)).map(([id]) => session.index.entries.get(id)!)
    const mine = words.filter(e => e.status !== 'known').map(e => displayWord(e.word))
    const fresh = session.catchCandidates(3).map(c => c.lemma)
    const summary = [mine.length ? `Your words: ${escapeHtml(mine.join(', '))}` : 'None of your words this time.', fresh.length ? `New to you: ${escapeHtml(fresh.join(', '))}` : ''].filter(Boolean).join('\n')
    await bot.sendTranscript(m.from, said.length ? said.map(t => highlightForTelegram(t, session.index)).join('. ') + '.' : '(no speech recognized)', summary)
    setStatus('ready', 'Voice note finished')
    if (m.canReply && !m.own) offerReply(m.chatId, m.from, false)
  } catch (err) {
    voiceNote = null
    console.warn('[telegram] voice note failed', err)
    void bot.sendToOwner(`Could not play that voice note on the glasses: ${(err as Error).message}.`)
  }
  if (wasListening && !micOn) await startMic()
}

async function openReply() {
  if (!hud || !replyTarget) return
  const set = QUICK_REPLIES[settings.lang]
  replyList = replyTarget.question ? set.answer : set.other
  // The message stays above the list, cut to what fits without scrolling.
  const about = messageCaption?.text ?? `${replyTarget.name}:`
  screenCaption = about.length > 150 ? about.slice(0, 149).trimEnd() + '…' : about
  hud.clearReplyHint()
  hud.showCatch(replyList.map(r => ({ lemma: r, meaning: '' })), 'reply')
  syncHud()
}

async function sendQuickReply(i: number) {
  const target = replyTarget
  const text = replyList?.[i]
  replyList = null
  replyTarget = null
  messageCaption = null
  hud?.showLive()
  if (target && text && bot) {
    console.log('[overheard:reply]', text)
    try {
      await bot.sendReply(target.chatId, text)
      hud?.showNote(target.name, 2400, 'sent')
    } catch {
      hud?.showNote(target.name, 2400, 'failed')
    }
  }
  render()
}

function saveTelegram(state: BotState | null) {
  store.set('telegram', state, { bridge: false })
}

async function connectTelegram(token: string, base?: string, linkCode?: string) {
  bot?.stop()
  const previous = await store.get<BotState | null>('telegram', null)
  const state: BotState =
    previous && previous.token === token ? { ...previous, base } : { token, base, linkCode: linkCode ?? newLinkCode(), partners: {}, offset: 0 }
  botApi = new TelegramApi(token, base ?? TELEGRAM_API)
  bot = new OverheardBot(botApi, state, {
    addWords: addTelegramWords,
    wordsSummary: () => {
      const entries = [...session.index.entries.values()]
      return {
        total: entries.length,
        learning: entries.filter(e => e.status === 'learning').length,
        due: entries.filter(e => e.status === 'due').map(e => e.word),
        language: settings.lang === 'fr' ? 'French' : 'English',
      }
    },
    recapHtml,
    deliver: deliverFromTelegram,
    removeCaught: lemma => {
      const before = caught.length
      caught = caught.filter(c => c.lemma !== lemma)
      session.caught = session.caught.filter(c => c.lemma !== lemma)
      store.set('caught', caught)
      render()
      return caught.length < before
    },
    changed: s => {
      saveTelegram(s)
      render()
    },
  })
  saveTelegram(state)
  void bot.start()
  render()
}

function disconnectTelegram() {
  bot?.stop()
  bot = null
  botApi = null
  replyTarget = null
  saveTelegram(null)
  render()
}

// ---------- catch ----------

async function catchWord() {
  catchList = session.catchCandidates(3)
  render()
  if (!catchList.length) {
    const empty = catchList
    window.setTimeout(() => {
      if (catchList === empty) {
        catchList = null
        render()
      }
    }, 2500)
    hud?.showNote('nothing new', 2000)
    return
  }
  if (!hud) return
  console.log('[overheard:catch]', catchList.map(c => c.lemma).join(','))
  hud.showCatch(catchList.map(c => ({ lemma: c.lemma, meaning: c.meaning ?? 'meaning added on sync' })))
  showCatchContext(0)
}

/** The few words around the selected candidate, with the candidate in capitals. */
function showCatchContext(i: number) {
  const c = catchList?.[i]
  if (c) {
    screenCaption = `…${c.sentence}…`
  } else {
    screenCaption = ' '
  }
  syncHud()
}

async function saveCandidate(i: number) {
  const c = catchList?.[i]
  catchList = null
  if (c) {
    const w = session.addCaught(c)
    if (!caught.some(x => x.lemma === w.lemma && x.lang === w.lang)) caught.push(w)
    store.set('caught', caught)
    void bot?.sendCaught(w).catch(() => undefined)
  }
  if (hud) {
    hud.showLive()
    if (c) {
      holdPopsUntil = Date.now() + 2200
      console.log('[overheard:pop]', 'saved', c.lemma)
      hud.showPop({ word: c.lemma, meaning: c.meaning ?? 'meaning added on sync', kind: 'saved', count: 1 })
      window.setTimeout(() => {
        if (!popping) hud?.dismissPop()
      }, 2200)
    }
  }
  render()
}

async function dismissCatch() {
  catchList = null
  if (hud && hud.screen !== 'live') hud.showLive()
  render()
}

// ---------- screens ----------

function fmtTime(sec: number) {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}

async function showRecap() {
  const s = session.stats()
  stopDemo()
  await stopMic()
  paused = true
  setStatus('paused', 'Session recap')
  void bot?.sendRecap().catch(() => undefined)
  if (!hud) return
  // Under the numbers: the words heard most, and the words caught.
  const top = s.top
    .slice(0, 4)
    .map(t => displayWord(t.word))
    .join('  ·  ')
  const mine = caught.filter(c => c.lang === settings.lang)
  const lines = [`${fmtTime(s.seconds)}${top ? `   ${top}` : ''}`]
  if (mine.length) lines.push(`+ ${mine.map(c => c.lemma).slice(-4).join('  ·  ')}`)
  screenCaption = lines.join('\n')
  console.log('[overheard:recap]')
  hud.showRecap({ time: fmtTime(s.seconds), understood: s.understoodPct, words: s.wordsHeard, reviews: s.reviews, caught: mine.length })
  syncHud()
}

async function resumeFromRecap() {
  hud?.showLive()
  render()
  if (bridge) await startMic()
}

async function switchLanguage(lang?: Lang) {
  stopDemo()
  const wasListening = micOn
  await stopMic()
  settings.lang = lang ?? (settings.lang === 'fr' ? 'en' : 'fr')
  store.set('settings', settings)
  modelFailed = false
  newSession()
  hud?.showLive()
  render()
  await ensureModel()
  if (wasListening) await startMic()
}

function toggleMode(mode?: Mode) {
  settings.mode = mode ?? (settings.mode === 'captions' ? 'focus' : 'captions')
  store.set('settings', settings)
  render()
}

// ---------- glasses events ----------

function eventTypeOf(envelope?: { eventType?: OsEventTypeList }): OsEventTypeList | null {
  if (!envelope) return null
  return envelope.eventType ?? OsEventTypeList.CLICK_EVENT
}

let cleanedUp = false
function cleanup() {
  if (cleanedUp) return
  cleanedUp = true
  stopDemo()
  void bridge?.audioControl(false)
  store.set('caught', caught)
}

function onGlassesEvent(event: EvenHubEvent) {
  const pcm = event.audioEvent?.audioPcm
  if (pcm) {
    if (micOn) onAudio(pcm)
    return
  }
  if (!hud) return

  if (event.menuItemClickEvent) {
    const id = event.menuItemClickEvent.itemID
    if (id === MENU.pause) void (micOn || demo ? stopAll() : startMic())
    else if (id === MENU.mode) toggleMode()
    else if (id === MENU.language) void switchLanguage()
    else if (id === MENU.demo) void playDemo()
    else if (id === MENU.recap) void showRecap()
    return
  }

  const sys = eventTypeOf(event.sysEvent)
  const txt = eventTypeOf(event.textEvent)

  if (sys === OsEventTypeList.SYSTEM_EXIT_EVENT || sys === OsEventTypeList.ABNORMAL_EXIT_EVENT) {
    cleanup()
    return
  }
  if (sys === OsEventTypeList.FOREGROUND_EXIT_EVENT) {
    store.set('caught', caught)
    return
  }
  if (sys === OsEventTypeList.FOREGROUND_ENTER_EVENT) {
    render()
    return
  }

  if (sys === OsEventTypeList.DOUBLE_CLICK_EVENT || txt === OsEventTypeList.DOUBLE_CLICK_EVENT) handleGesture('double')
  else if (sys === OsEventTypeList.CLICK_EVENT || txt === OsEventTypeList.CLICK_EVENT) handleGesture('click')
  else if (txt === OsEventTypeList.SCROLL_TOP_EVENT) handleGesture('up')
  else if (txt === OsEventTypeList.SCROLL_BOTTOM_EVENT) handleGesture('down')
}

type Gesture = 'click' | 'double' | 'up' | 'down'

/** One touch on the temple or the ring (or a button under the browser preview). */
function handleGesture(gesture: Gesture) {
  if (!hud) return
  const click = gesture === 'click'
  const double = gesture === 'double'
  const up = gesture === 'up'
  const down = gesture === 'down'

  switch (hud.screen) {
    case 'live':
      if (double) void showRecap()
      else if (click) void (replyTarget && Date.now() < replyTarget.until ? openReply() : catchWord())
      else if (up || down) toggleMode()
      break
    case 'catch':
      if (replyList) {
        // Quick replies to a Telegram message.
        if (double) void sendQuickReply(-1)
        else if (up || down) hud.moveCatch(up ? -1 : 1)
        else if (click) void sendQuickReply(hud.catchSelection)
      } else if (double) void dismissCatch()
      else if (up || down) showCatchContext(hud.moveCatch(up ? -1 : 1))
      else if (click) {
        const idx = hud.catchSelection
        if (catchList && idx < catchList.length) void saveCandidate(idx)
        else void dismissCatch()
      }
      break
    case 'recap':
      if (double) void (hosted ? hud.exit() : resumeFromRecap())
      else if (click) void resumeFromRecap()
      break
  }
}

// ---------- boot ----------

async function loadMyWorden() {
  // Words exported from the learner's Worden notebook, kept next to the app
  // (public/worden/<lang>.json, git-ignored) or imported on the phone.
  const stored = await store.get<Record<Lang, VocabEntry[]>>('mywords', { fr: [], en: [] })
  myWords = { fr: stored.fr ?? [], en: stored.en ?? [] }
  for (const lang of ['fr', 'en'] as Lang[]) {
    if (myWords[lang].length) continue
    try {
      const res = await fetch(new URL(`worden/${lang}.json`, document.baseURI))
      if (res.ok) myWords[lang] = parseWordenExport(await res.text(), lang)
    } catch {
      // Not present: demo words only.
    }
  }
}

async function boot() {
  const root = document.getElementById('app')!
  phoneRender = mountPhone(root, {
    gesture: g => handleGesture(g),
    connectTelegram: token => void connectTelegram(token),
    disconnectTelegram,
    bands: () => {
      spectrum.settle()
      return spectrum.bands
    },
    setLang: lang => void switchLanguage(lang),
    setMode: mode => toggleMode(mode),
    setVocabSource: src => {
      settings.vocabSource = src
      store.set('settings', settings)
      newSession()
      render()
    },
    listen: () => void startMic(),
    playDemo: () => void playDemo(),
    stop: () => void stopAll(),
    catchWord: () => void catchWord(),
    saveCandidate: i => void saveCandidate(i),
    dismissCatch: () => void dismissCatch(),
    copyForWorden: async () => {
      const payload = JSON.stringify(caughtToWorden(caught, settings.lang), null, 2)
      try {
        await navigator.clipboard.writeText(payload)
        return 'Copied. Paste it to Claude with the Worden connector, or into Worden.'
      } catch {
        console.log(payload)
        return payload
      }
    },
    downloadCaught: () => {
      const blob = new Blob([JSON.stringify(caughtToWorden(caught, settings.lang), null, 2)], { type: 'application/json' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `overheard-caught-${settings.lang}.json`
      a.click()
    },
    clearCaught: () => {
      caught = []
      session.caught = []
      store.set('caught', caught)
      render()
    },
    importWorden: json => {
      try {
        const words = parseWordenExport(json, settings.lang)
        if (!words.length) return 'No words found for this language.'
        myWords[settings.lang] = words
        store.set('mywords', myWords, { bridge: false })
        settings.vocabSource = 'mine'
        store.set('settings', settings)
        newSession()
        render()
        return `Imported ${words.length} words.`
      } catch (err) {
        return `Could not read that JSON: ${(err as Error).message}`
      }
    },
    recap: () => void showRecap(),
  })

  newSession()
  render()

  bridge = await Promise.race([waitForEvenAppBridge(), sleep(2500).then(() => null)])
  // The SDK also initialises in a plain browser; only the Even App provides the Flutter channel.
  hosted = !!bridge && typeof (window as unknown as { flutter_inappwebview?: unknown }).flutter_inappwebview !== 'undefined'
  if (!hosted) bridge = null
  store = new Store(bridge)
  // Wiping saved state from a link is for local development only.
  if (LOCAL_DEV && new URLSearchParams(location.search).get('reset') === '1') {
    // Fresh start for demos: forget caught words and settings.
    store.set('caught', [])
    store.set('settings', {})
    store.set('telegram', null, { bridge: false })
    store.set('extrawords', {}, { bridge: false })
  }
  settings = { ...settings, ...(await store.get<Partial<Settings>>('settings', {})) }
  caught = await store.get<CaughtWord[]>('caught', [])
  await loadMyWorden()
  extraWords = { fr: [], en: [], ...(await store.get<Partial<Record<Lang, VocabEntry[]>>>('extrawords', {})) }
  // URL overrides, handy for demos: ?lang=en&mode=captions&demo=1
  const q = new URLSearchParams(location.search)
  const qLang = q.get('lang')
  const qMode = q.get('mode')
  if (qLang === 'fr' || qLang === 'en') settings.lang = qLang
  if (qMode === 'captions' || qMode === 'focus') settings.mode = qMode
  if (q.get('vocab') === 'mine' || q.get('vocab') === 'demo') settings.vocabSource = q.get('vocab') as 'mine' | 'demo'
  if (q.get('mine') === '0') myWords = { fr: [], en: [] }
  newSession()
  // Captions in the app's own dot-matrix type; on a slow link (real glasses) they move to the
  // glasses' own font by themselves. captions=matrix or captions=system pins one of the two.
  const qCaptions = q.get('captions')
  const captionType = qCaptions === 'system' || qCaptions === 'matrix' ? qCaptions : 'auto'
  // linkdelay=300 makes every picture take 300 ms longer, like a real BLE link.
  const linkDelay = Number(q.get('linkdelay')) || 0
  const through = (sink: HudSink): HudSink => (linkDelay > 0 ? new SlowSink(sink, linkDelay) : sink)

  if (bridge) {
    hud = new Hud(through(new BridgeSink(bridge)), spectrum, captionType)
    hud.onLayoutChange = syncHud
    bridge.onEvenHubEvent(onGlassesEvent)
    await hud.start()
    window.addEventListener('beforeunload', cleanup)
  } else {
    // No glasses: draw the display on the page, driven by the same code.
    hud = new Hud(through(new PreviewSink(document.getElementById('preview') as HTMLCanvasElement)), spectrum, captionType)
    hud.onLayoutChange = syncHud
    await hud.start()
  }
  render()

  // Telegram: reconnect the saved bot (URL options point tests at a mock API).
  const savedBot = await store.get<BotState | null>('telegram', null)
  // Test hooks, local development only: a link must never be able to point someone's
  // page at another "Telegram" (their caught sentences would go there).
  if (LOCAL_DEV && q.get('tgtoken')) void connectTelegram(q.get('tgtoken')!, q.get('tgapi') ?? undefined, q.get('tgcode') ?? undefined)
  else if (savedBot?.token) void connectTelegram(savedBot.token, savedBot.base)

  const params = new URLSearchParams(location.search)
  if (params.get('demo') === '1') await playDemo()
  else if (hosted && params.get('mic') !== '0') await startMic()
  else await ensureModel()

}

void boot()

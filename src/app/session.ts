import type { Lang, VocabEntry } from '../vocab/types'
import type { Lexicon, VocabIndex } from '../vocab/index'
import { tokenize } from '../vocab/normalize'
import { isCommon, isStopword } from '../vocab/stopwords'
import { pickCandidates, type CatchCandidate, type HeardToken } from '../vocab/catch'

export interface PopEvent {
  entry: VocabEntry
  /** Times this word was heard in the session, this time included. */
  count: number
  /** First time a due word was heard: counts as a review in real speech. */
  review: boolean
}

export interface CaughtWord {
  lemma: string
  meaning?: string
  surface: string
  sentence: string
  lang: Lang
  at: number
}

export interface Utterance {
  text: string
  tokens: string[]
  at: number
  /** When its first words were heard. */
  since?: number
  /** Words the recognizer scored below the confidence threshold. */
  unsure?: Set<string>
}

const MIN_CONFIDENCE = 0.6
/** A silence this long before a sentence starts a new page of captions. */
const NEW_PAGE_PAUSE_MS = 6000
/** A saved word pops again only after this pause, so frequent words do not flood the display. */
const POP_COOLDOWN_MS = 45_000

export interface CaptionPiece {
  text: string
  kind: 'plain' | 'known' | 'learning' | 'due'
}

export interface SessionStats {
  seconds: number
  understoodPct: number
  wordsHeard: number
  timesHeard: number
  reviews: number
  caught: number
  top: { word: string; count: number }[]
}

/**
 * One listening session. Feeds on partial and final recognizer results and
 * turns them into pops, captions, a comprehension meter and catch candidates.
 */
export class Session {
  readonly lang: Lang
  /** Replaced when words are added while a session runs (their ids stay stable). */
  index: VocabIndex
  readonly lexicon: Lexicon
  readonly startedAt = Date.now()
  finals: Utterance[] = []
  partial: Utterance | null = null
  heard = new Map<string, number>()
  reviewed = new Set<string>()
  caught: CaughtWord[] = []
  private poppedThisUtterance = new Map<string, number>()
  private lastPopAt = new Map<string, number>()
  private understood = 0
  private total = 0
  /** Sentences finished so far, counting those no longer kept. */
  private finalsSeen = 0
  /** The caption page: which sentence opens it, and how many of that sentence's words earlier pages already showed. */
  private pageFrom = 0
  private pageSkip = 0

  constructor(index: VocabIndex, lexicon: Lexicon) {
    this.index = index
    this.lexicon = lexicon
    this.lang = index.lang
  }

  onPartial(text: string): PopEvent[] {
    text = tidy(text, this.lang)
    const tokens = tokenize(text, this.lang)
    this.partial = tokens.length ? { text, tokens, at: Date.now(), since: this.partial?.since ?? Date.now() } : null
    return this.collectPops(tokens)
  }

  onFinal(text: string, words: { word: string; conf: number }[] = []): PopEvent[] {
    text = tidy(text, this.lang)
    const tokens = tokenize(text, this.lang)
    const pops = this.collectPops(tokens)
    if (tokens.length) {
      const cov = this.index.coverage(tokens)
      this.understood += cov.understood
      this.total += cov.total
      const unsure = new Set<string>()
      for (const w of words) if (w.conf < MIN_CONFIDENCE) for (const t of tokenize(w.word, this.lang)) unsure.add(t)
      this.finals.push({ text, tokens, at: Date.now(), since: this.partial?.since ?? Date.now(), unsure })
      this.finalsSeen++
      if (this.finals.length > 200) this.finals.shift()
    }
    this.partial = null
    this.poppedThisUtterance.clear()
    return pops
  }

  /** Pops only the occurrences not popped yet in this utterance (partials grow). */
  private collectPops(tokens: string[]): PopEvent[] {
    const counts = new Map<string, number>()
    for (const h of this.index.match(tokens)) counts.set(h.entryId, (counts.get(h.entryId) ?? 0) + 1)
    const pops: PopEvent[] = []
    for (const [id, n] of counts) {
      const already = this.poppedThisUtterance.get(id) ?? 0
      if (n <= already) continue
      this.poppedThisUtterance.set(id, n)
      const entry = this.index.entries.get(id)!
      for (let k = already; k < n; k++) {
        const count = (this.heard.get(id) ?? 0) + 1
        this.heard.set(id, count)
        const review = entry.status === 'due' && !this.reviewed.has(id)
        if (review) this.reviewed.add(id)
        if (entry.status === 'known' || isStopword(entry.word.toLowerCase(), this.lang)) continue
        // Everyday words are counted quietly unless they are due today.
        if (!review && isCommon(tokenize(this.index.entries.get(id)!.word, this.lang).join(' '), this.lang)) continue
        const now = Date.now()
        if (!review && now - (this.lastPopAt.get(id) ?? -Infinity) < POP_COOLDOWN_MS) continue
        this.lastPopAt.set(id, now)
        pops.push({ entry, count, review })
      }
    }
    return pops
  }

  understoodPct(): number {
    const partialCov = this.partial ? this.index.coverage(this.partial.tokens) : { understood: 0, total: 0 }
    const total = this.total + partialCov.total
    if (!total) return 0
    return Math.round(((this.understood + partialCov.understood) / total) * 100)
  }

  /** The latest speech as caption pieces, saved words marked by status. */
  captionPieces(maxTokens = 40): CaptionPiece[] {
    const utts = [...this.finals.slice(-4), ...(this.partial ? [this.partial] : [])]
    const pieces: CaptionPiece[] = []
    for (const u of utts) {
      const hits = this.index.match(u.tokens)
      let i = 0
      for (const h of hits) {
        if (h.start > i) pieces.push({ text: joinTokens(u.tokens.slice(i, h.start)), kind: 'plain' })
        const status = this.index.entries.get(h.entryId)!.status
        pieces.push({ text: joinTokens(u.tokens.slice(h.start, h.end)), kind: status })
        i = h.end
      }
      if (i < u.tokens.length) pieces.push({ text: joinTokens(u.tokens.slice(i)), kind: 'plain' })
      pieces.push({ text: '/', kind: 'plain' })
    }
    if (pieces.length && pieces[pieces.length - 1].text === '/') pieces.pop()
    // Keep roughly the last maxTokens words.
    let words = 0
    let start = pieces.length
    while (start > 0 && words < maxTokens) {
      start--
      words += pieces[start].text.split(' ').length
    }
    return pieces.slice(start)
  }

  /**
   * Caption text for the glasses. It reads like ordinary prose: a capital at
   * the start of each sentence, a full stop where the speaker paused, and no
   * marks inside it. Saved words are shown by the word card, not in the text.
   */
  captionText(maxChars = 150): string {
    const sentences = this.finals.slice(-4).map(u => asSentence(u.tokens, this.lang, true))
    if (this.partial) sentences.push(asSentence(this.partial.tokens, this.lang, false))
    // Older sentences leave whole, so the text never starts in the middle of one if it can help it.
    while (sentences.length > 1 && sentences.join(' ').length > maxChars) sentences.shift()
    let text = sentences.join(' ')
    if (text.length > maxChars) {
      text = text.slice(text.length - maxChars)
      const cut = text.indexOf(' ')
      text = '…' + (cut >= 0 ? text.slice(cut + 1) : text)
    }
    return text
  }

  /**
   * Captions as pages of a book, for a display where moving text costs reading
   * time. Sentences fill the page in order and stay where they are. When the
   * next one does not fit, or the speaker comes back after a long silence, a
   * new page starts with it. A sentence longer than a page continues on the
   * next page from the first word that did not fit.
   */
  captionPage(fits: (text: string) => boolean): string {
    const base = this.finalsSeen - this.finals.length
    const last = this.finalsSeen - (this.partial ? 0 : 1)
    const at = (i: number): Utterance | null => (i < this.finalsSeen ? this.finals[i - base] : this.partial)
    const sentence = (i: number, skip: number, upTo?: number): string => {
      const u = at(i)
      if (!u) return ''
      let text = joinTokens(u.tokens.slice(skip, upTo))
      if (!text) return ''
      if (this.lang === 'en') text = text.replace(/\bi\b/g, 'I')
      if (skip === 0) text = text[0].toUpperCase() + text.slice(1)
      return i < this.finalsSeen && upTo === undefined ? `${text}.` : text
    }
    const page = () => {
      const parts: string[] = []
      for (let i = this.pageFrom; i <= last; i++) parts.push(sentence(i, i === this.pageFrom ? this.pageSkip : 0))
      return parts.filter(Boolean).join(' ')
    }
    if (this.pageFrom < base) {
      this.pageFrom = base
      this.pageSkip = 0
    }
    if (last < this.pageFrom) return ''
    // Back after a silence: what was said before it belongs to an earlier page.
    for (let i = last; i > this.pageFrom; i--) {
      const u = at(i)
      const before = at(i - 1)
      if (u && before && (u.since ?? u.at) - before.at > NEW_PAGE_PAUSE_MS) {
        this.pageFrom = i
        this.pageSkip = 0
        break
      }
    }
    for (let turn = 0; turn < 40; turn++) {
      if ((at(this.pageFrom)?.tokens.length ?? 0) <= this.pageSkip) this.pageSkip = 0
      const text = page()
      if (!text || fits(text)) return text
      if (last > this.pageFrom) {
        // The sentence that did not fit opens the next page.
        this.pageFrom = last
        this.pageSkip = 0
        continue
      }
      // One sentence, longer than a page: turn the page inside it.
      const n = at(last)!.tokens.length
      let shown = n - this.pageSkip - 1
      while (shown > 0 && !fits(sentence(last, this.pageSkip, this.pageSkip + shown))) shown--
      if (shown <= 0) return text
      this.pageSkip += shown
    }
    return page()
  }

  recentHeard(maxTokens = 30): HeardToken[] {
    const utts = [...this.finals.slice(-8), ...(this.partial ? [this.partial] : [])]
    const out: HeardToken[] = []
    for (const u of utts) {
      const sentence = joinTokens(u.tokens)
      u.tokens.forEach((token, i) =>
        out.push({
          token,
          sentence,
          context: joinTokens(u.tokens.slice(Math.max(0, i - 7), i + 6)),
          at: u.at * 1000 + i,
          unsure: u.unsure?.has(token),
        }),
      )
    }
    return out.slice(-maxTokens)
  }

  catchCandidates(max = 3): CatchCandidate[] {
    // Newest words first; look further back only when the last seconds held nothing new.
    const recent = pickCandidates(this.recentHeard(30), this.index, this.lexicon, this.lang, max)
    if (recent.length) return recent
    return pickCandidates(this.recentHeard(70), this.index, this.lexicon, this.lang, max)
  }

  addCaught(c: CatchCandidate): CaughtWord {
    const word: CaughtWord = { lemma: c.lemma, meaning: c.meaning, surface: c.surface, sentence: c.sentence, lang: this.lang, at: Date.now() }
    if (!this.caught.some(w => w.lemma === word.lemma)) this.caught.push(word)
    return word
  }

  stats(): SessionStats {
    let times = 0
    for (const [id, n] of this.heard) if (this.index.entries.get(id)!.status !== 'known') times += n
    const top = [...this.heard.entries()]
      .map(([id, count]) => ({ entry: this.index.entries.get(id)!, count }))
      .filter(x => x.entry.status !== 'known')
      .sort((a, b) => b.count - a.count)
      .slice(0, 4)
      .map(x => ({ word: x.entry.word, count: x.count }))
    return {
      seconds: Math.round((Date.now() - this.startedAt) / 1000),
      understoodPct: this.understoodPct(),
      wordsHeard: [...this.heard.keys()].filter(id => this.index.entries.get(id)!.status !== 'known').length,
      timesHeard: times,
      reviews: this.reviewed.size,
      caught: this.caught.length,
      top,
    }
  }
}

/** Spells out the abbreviations the French recognizer writes ("n°" for numéro, "h" for heures). */
function tidy(text: string, lang: Lang): string {
  if (lang !== 'fr') return text
  return text.replace(/\bn°/g, 'numéro').replace(/(?<=\S )h(?= |$)/g, 'heures')
}

/** Recognizer tokens as a readable sentence: capital first letter, "I" in English, a full stop once it has ended. */
export function asSentence(tokens: string[], lang: Lang, finished: boolean): string {
  let text = joinTokens(tokens)
  if (!text) return ''
  if (lang === 'en') text = text.replace(/\bi\b/g, 'I')
  text = text[0].toUpperCase() + text.slice(1)
  return finished ? `${text}.` : text
}

/** Joins tokens back into text, re-attaching French elisions ("l'" + "école"). */
export function joinTokens(tokens: string[]): string {
  let out = ''
  for (const t of tokens) {
    if (!out) out = t
    else if (out.endsWith("'")) out += t
    else out += ' ' + t
  }
  return out
}

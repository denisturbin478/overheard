import type { Hit, Lang, LexiconEntry, VocabEntry } from './types'
import { expandForms, headwordVariants } from './forms'
import { isNumberToken, stripAccents } from './normalize'
import { isStopword } from './stopwords'

interface Pattern {
  entryId: string
  tokens: string[]
}

/**
 * Finds saved words in a token stream. Patterns are indexed by their first
 * token and matched longest-first, so "ça vaut le coup" wins over "coup".
 */
export class VocabIndex {
  readonly lang: Lang
  readonly entries = new Map<string, VocabEntry>()
  private byFirst = new Map<string, Pattern[]>()

  constructor(entries: VocabEntry[], lang: Lang) {
    this.lang = lang
    for (const e of entries) {
      if (e.lang !== lang) continue
      // Saved function words ("de", "le", "the") are understood but never highlighted.
      const single = headwordVariants(e.word, lang)
      const isFunctionWord = single.length > 0 && single.every(v => !v.includes(' ') && isStopword(v, lang))
      this.entries.set(e.id, isFunctionWord && e.status !== 'known' ? { ...e, status: 'known' } : e)
      const bases = new Set(headwordVariants(e.word, lang).map(v => v.replace(/[’‘]/g, "'")))
      for (const form of expandForms(e.word, lang, e.forms)) {
        // A generated form that is a function word ("a" from avoir, "parce" from parc)
        // would fire on every sentence. Keep it only if it is the saved word itself.
        if (!form.includes(' ') && isStopword(form, lang) && !bases.has(form)) continue
        this.addPattern(e.id, form)
      }
    }
    for (const list of this.byFirst.values()) list.sort((a, b) => b.tokens.length - a.tokens.length)
  }

  private addPattern(entryId: string, form: string) {
    const tokens = form.split(' ')
    const keys = new Set([tokens[0]])
    // Accent-blind fallback for longer words ("evenement" vs "événement").
    if (tokens[0].length >= 5) keys.add(stripAccents(tokens[0]))
    for (const key of keys) {
      const list = this.byFirst.get(key) ?? []
      if (!list.some(p => p.entryId === entryId && p.tokens.join(' ') === form)) list.push({ entryId, tokens })
      this.byFirst.set(key, list)
    }
  }

  /** True if a saved multi-word phrase starts with this token ("pull" for "pull off"). */
  startsPhrase(token: string): boolean {
    return (this.byFirst.get(token) ?? []).some(p => p.tokens.length > 1)
  }

  get size(): number {
    return this.entries.size
  }

  /** Greedy longest match, non-overlapping. */
  match(tokens: string[]): Hit[] {
    const hits: Hit[] = []
    let i = 0
    while (i < tokens.length) {
      const t = tokens[i]
      const candidates = this.byFirst.get(t) ?? this.byFirst.get(stripAccents(t))
      let found: Pattern | undefined
      if (candidates) {
        for (const p of candidates) {
          if (i + p.tokens.length > tokens.length) continue
          let ok = true
          for (let k = 1; k < p.tokens.length; k++) {
            const a = tokens[i + k]
            const b = p.tokens[k]
            if (a !== b && stripAccents(a) !== stripAccents(b)) {
              ok = false
              break
            }
          }
          if (ok) {
            found = p
            break
          }
        }
      }
      if (found) {
        hits.push({ entryId: found.entryId, start: i, end: i + found.tokens.length, surface: tokens.slice(i, i + found.tokens.length).join(' ') })
        i += found.tokens.length
      } else {
        i += 1
      }
    }
    return hits
  }

  /** Share of tokens the learner can be expected to understand. */
  coverage(tokens: string[], hits = this.match(tokens)): { understood: number; total: number } {
    const covered = new Array<boolean>(tokens.length).fill(false)
    for (const h of hits) for (let k = h.start; k < h.end; k++) covered[k] = true
    let understood = 0
    tokens.forEach((t, i) => {
      if (covered[i] || isStopword(t, this.lang) || isNumberToken(t)) understood++
    })
    return { understood, total: tokens.length }
  }
}

/** Maps any surface form to its dictionary entry, for words that are not saved yet. */
export class Lexicon {
  private byForm = new Map<string, LexiconEntry>()

  constructor(entries: LexiconEntry[], lang: Lang) {
    for (const e of entries) {
      for (const f of expandForms(e.lemma, lang, e.forms)) {
        if (f.includes(' ')) continue
        // The lemma itself always wins over a generated form of another lemma.
        if (!this.byForm.has(f) || f === e.lemma) this.byForm.set(f, e)
      }
    }
  }

  lookup(token: string): LexiconEntry | undefined {
    return this.byForm.get(token) ?? this.byForm.get(stripAccents(token))
  }
}

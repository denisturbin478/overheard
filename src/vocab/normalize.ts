import type { Lang } from './types'

const APOSTROPHES = /[’‘ʼ`´]/g
const EDGE_PUNCT = /^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu

/** French words that keep their apostrophe inside the word. */
const FR_KEEP_WHOLE = new Set(["aujourd'hui", "presqu'île", "quelqu'un", "prud'homme"])
/** French elided articles and pronouns that attach to the next word. */
const FR_ELISIONS = new Set(["l'", "d'", "j'", "m'", "t'", "s'", "n'", "c'", "qu'", "jusqu'", "lorsqu'", "puisqu'"])

export function normalizeWord(raw: string): string {
  return raw.normalize('NFC').toLowerCase().replace(APOSTROPHES, "'").replace(EDGE_PUNCT, '')
}

export function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '')
}

/**
 * Splits text into normalized word tokens. French elisions become their own
 * token ("l'école" gives "l'" and "école") so that "école" matches the saved word.
 */
export function tokenize(text: string, lang: Lang): string[] {
  const out: string[] = []
  const clean = text.normalize('NFC').replace(APOSTROPHES, "'")
  for (const piece of clean.split(/[\s,.;:!?«»"()\[\]{}…]+/u)) {
    const w = normalizeWord(piece)
    if (!w) continue
    if (lang === 'fr' && w.includes("'") && !FR_KEEP_WHOLE.has(w)) {
      const idx = w.indexOf("'")
      const head = w.slice(0, idx + 1)
      const tail = w.slice(idx + 1)
      if (FR_ELISIONS.has(head) && tail) {
        out.push(head)
        // Recurse once for "qu'aujourd'hui" style chains.
        out.push(...tokenize(tail, lang))
        continue
      }
    }
    out.push(w)
  }
  return out
}

export function isNumberToken(t: string): boolean {
  return /^\p{N}+([.,]\p{N}+)?$/u.test(t)
}

export interface TokenSpan {
  token: string
  /** Position of the token in the original text, end exclusive. */
  start: number
  end: number
}

/**
 * Like tokenize, but keeps where each token sits in the original text, so
 * written messages can be highlighted without losing their punctuation.
 */
export function tokenSpans(text: string, lang: Lang): TokenSpan[] {
  const out: TokenSpan[] = []
  for (const m of text.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'’‘ʼ-]*/gu)) {
    const word = m[0].replace(/['’‘ʼ-]+$/u, '')
    const start = m.index ?? 0
    const norm = normalizeWord(word)
    if (!norm) continue
    if (lang === 'fr' && norm.includes("'") && !FR_KEEP_WHOLE.has(norm)) {
      const idx = norm.indexOf("'")
      const head = norm.slice(0, idx + 1)
      if (FR_ELISIONS.has(head) && norm.length > idx + 1) {
        out.push({ token: head, start, end: start + idx + 1 })
        for (const t of tokenSpans(word.slice(idx + 1), lang)) out.push({ token: t.token, start: start + idx + 1 + t.start, end: start + idx + 1 + t.end })
        continue
      }
    }
    out.push({ token: norm, start, end: start + word.length })
  }
  return out
}

import type { Lang } from './types'
import type { Lexicon, VocabIndex } from './index'
import { isNumberToken } from './normalize'
import { isCommon, isStopword } from './stopwords'

export interface HeardToken {
  token: string
  /** Text of the whole utterance this token belongs to. */
  sentence: string
  /** A few words around the token: shown on the glasses and saved as the example. */
  context: string
  /** Wall-clock time (ms) the token was heard. */
  at: number
  /** The recognizer was unsure about this word: never offer it. */
  unsure?: boolean
}

export interface CatchCandidate {
  surface: string
  lemma: string
  meaning?: string
  sentence: string
}

/**
 * Picks the words a learner most likely meant when they tapped "catch":
 * the most recent words that are neither saved nor function words. People
 * tap right after the word that lost them, so recency is the strongest signal.
 */
export function pickCandidates(
  heard: HeardToken[],
  index: VocabIndex,
  lexicon: Lexicon,
  lang: Lang,
  max = 3,
): CatchCandidate[] {
  const savedSurfaces = new Set<string>()
  // Tokens that belong to saved words are not candidates.
  const bySentence = new Map<string, HeardToken[]>()
  for (const h of heard) {
    const list = bySentence.get(h.sentence) ?? []
    list.push(h)
    bySentence.set(h.sentence, list)
  }
  for (const list of bySentence.values()) {
    const toks = list.map(t => t.token)
    for (const hit of index.match(toks)) {
      for (let k = hit.start; k < hit.end; k++) savedSurfaces.add(`${list[k].at}:${toks[k]}`)
    }
  }

  const out: CatchCandidate[] = []
  const seenLemmas = new Set<string>()
  for (let i = heard.length - 1; i >= 0 && out.length < max; i--) {
    const h = heard[i]
    const t = h.token
    if (h.unsure || t.length < 3 || t.includes("'") || isStopword(t, lang) || isNumberToken(t)) continue
    // The start of a saved phrase that is still being spoken ("pull" before "it off").
    if (i >= heard.length - 3 && index.startsPhrase(t)) continue
    if (savedSurfaces.has(`${h.at}:${t}`)) continue
    const lex = lexicon.lookup(t)
    const lemma = lex?.lemma ?? t
    if (isCommon(t, lang) || isCommon(lemma, lang)) continue
    if (seenLemmas.has(lemma)) continue
    // A word already in the notebook under its lemma is not new either.
    if (index.match([lemma]).length > 0) continue
    seenLemmas.add(lemma)
    out.push({ surface: t, lemma, meaning: lex?.meaning, sentence: h.context })
  }
  return out
}

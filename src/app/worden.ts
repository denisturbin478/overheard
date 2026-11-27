import type { Lang, VocabEntry, WordStatus } from '../vocab/types'
import type { CaughtWord } from './session'

/**
 * Worden is the learner's vocabulary notebook. Words come in as an export
 * (the shape Worden's list_words returns) and caught words go back out in the
 * shape of Worden's add_words, ready to be added to the inbox in one go.
 */

interface WordenWord {
  word: string
  meaning?: string
  example?: string
  collection?: string
  due?: boolean
  known?: boolean
  status?: WordStatus
  language?: Lang
}

export function parseWordenExport(json: string, lang: Lang): VocabEntry[] {
  const data = JSON.parse(json) as unknown
  const list: WordenWord[] = Array.isArray(data)
    ? (data as WordenWord[])
    : ((data as { words?: WordenWord[] }).words ?? [])
  const out: VocabEntry[] = []
  list.forEach((w, i) => {
    if (!w || typeof w.word !== 'string' || !w.word.trim()) return
    if (w.language && w.language !== lang) return
    out.push({
      id: `w-${lang}-${i}`,
      word: w.word.trim(),
      meaning: typeof w.meaning === 'string' ? w.meaning.trim() : '',
      example: typeof w.example === 'string' ? w.example : undefined,
      collection: typeof w.collection === 'string' ? w.collection : undefined,
      lang,
      // Only the three known states: this value ends up in the page's markup.
      status: w.status === 'due' || w.status === 'known' || w.status === 'learning' ? w.status : w.due ? 'due' : w.known ? 'known' : 'learning',
    })
  })
  return out
}

export const CAUGHT_COLLECTION = 'Overheard'

/** Caught words as a Worden add_words request (at most 20 words per call). */
export function caughtToWorden(words: CaughtWord[], lang: Lang) {
  return {
    collection: CAUGHT_COLLECTION,
    language: lang,
    words: words
      .filter(w => w.lang === lang)
      .slice(0, 20)
      .map(w => ({
        word: w.lemma,
        meaning: w.meaning || '(add meaning)',
        example: capitalize(w.sentence) + '.',
      })),
  }
}

function capitalize(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s
}

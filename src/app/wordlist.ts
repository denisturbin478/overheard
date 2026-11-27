import type { Lang, VocabEntry, WordStatus } from '../vocab/types'
import type { CaughtWord } from './session'

/**
 * The learner's notebook is a plain word list kept on the phone. Words come in
 * from the Telegram chat ("word = meaning") or as a pasted JSON list, and the
 * words caught on the glasses can be copied out as JSON.
 */

interface ListedWord {
  word: string
  meaning?: string
  example?: string
  collection?: string
  due?: boolean
  known?: boolean
  status?: WordStatus
  language?: Lang
}

export function parseWordList(json: string, lang: Lang): VocabEntry[] {
  const data = JSON.parse(json) as unknown
  const list: ListedWord[] = Array.isArray(data)
    ? (data as ListedWord[])
    : ((data as { words?: ListedWord[] }).words ?? [])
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

/** Caught words as a JSON list, with the sentence each was heard in as its example. */
export function caughtToExport(words: CaughtWord[], lang: Lang) {
  return {
    collection: CAUGHT_COLLECTION,
    language: lang,
    words: words
      .filter(w => w.lang === lang)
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

export type Lang = 'fr' | 'en'

/**
 * How a saved word should behave when it is heard.
 * - due: a review is due today, so hearing it counts as a review in real speech
 * - learning: saved and still being learned, it pops on the glasses
 * - known: already mastered, it is only counted (quiet mark, no pop)
 */
export type WordStatus = 'due' | 'learning' | 'known'

export interface VocabEntry {
  id: string
  /** Headword as the learner saved it, e.g. "se débrouiller", "le quai", "reach out". */
  word: string
  meaning: string
  lang: Lang
  status: WordStatus
  example?: string
  collection?: string
  /** Extra surface forms to match, on top of the generated inflections. */
  forms?: string[]
}

export interface LexiconEntry {
  lemma: string
  meaning: string
  /** Extra surface forms (irregular plurals, conjugations) on top of generated ones. */
  forms?: string[]
}

export interface Hit {
  entryId: string
  /** Token span in the utterance, end is exclusive. */
  start: number
  end: number
  surface: string
}

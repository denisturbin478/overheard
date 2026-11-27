import { describe, expect, it } from 'vitest'
import { demoEn } from '../src/data/demo-en'
import { demoFr } from '../src/data/demo-fr'
import { expandForms } from '../src/vocab/forms'
import { Lexicon, VocabIndex } from '../src/vocab/index'
import { tokenize } from '../src/vocab/normalize'
import { pickCandidates } from '../src/vocab/catch'
import { Session } from '../src/app/session'

const words = (idx: VocabIndex, text: string) =>
  idx.match(tokenize(text, idx.lang)).map(h => idx.entries.get(h.entryId)!.word)

describe('tokenize', () => {
  it('splits French elisions', () => {
    expect(tokenize("D'ailleurs, qu'au guichet l'école aujourd'hui", 'fr')).toEqual(["d'", 'ailleurs', "qu'", 'au', 'guichet', "l'", 'école', "aujourd'hui"])
  })
})

describe('forms', () => {
  it('conjugates French verbs', () => {
    expect(expandForms('prévoir', 'fr')).toContain('prévois')
    expect(expandForms('acheter', 'fr')).toContain('achètes')
    expect(expandForms('se dépêcher', 'fr')).toContain('dépêche')
    expect(expandForms('manger', 'fr')).toContain('mangeons')
    expect(expandForms('maintenir', 'fr')).toContain('maintient')
    expect(expandForms('installer', 'fr')).not.toContain('instvais')
    expect(expandForms('savoir', 'fr')).toContain('sait')
  })
  it('inflects English phrasal verbs', () => {
    const f = expandForms('pull off', 'en')
    expect(f).toContain('pull it off')
    expect(f).toContain('pulled off')
    expect(expandForms('get back to sb', 'en')).toContain('got back to')
    expect(expandForms('hiccup', 'en')).toContain('hiccups')
    expect(expandForms('run into', 'en')).toContain('ran into')
    expect(expandForms('wrap up', 'en')).toContain('wrapped up')
  })
})

describe('matching the demo clips', () => {
  it('finds the French saved words', () => {
    const idx = new VocabIndex(demoFr.vocab, 'fr')
    const found = words(idx, demoFr.clip.text)
    for (const w of ['manquer', 'le quai', 'se débrouiller', "d'ailleurs", 'quand même', 'ça vaut le coup', 'le guichet', 'se retrouver', 'acheter']) {
      expect(found, w).toContain(w)
    }
    // Words that are in the notebook but not in the clip still inflect.
    expect(words(idx, 'prévois un plan, on se dépêche')).toEqual(['prévoir', 'le plan', 'se dépêcher'])
    const cov = idx.coverage(tokenize(demoFr.clip.text, 'fr'))
    expect(cov.understood / cov.total).toBeGreaterThan(0.75)
  })
  it('finds the English saved words', () => {
    const idx = new VocabIndex(demoEn.vocab, 'en')
    const found = words(idx, demoEn.clip.text)
    for (const w of ['wrap up', 'on track', 'hiccup', 'reach out to', 'bottom line', 'on hold', 'a stretch', 'pull off', 'touch base', 'run into']) {
      expect(found, w).toContain(w)
    }
    expect(words(idx, 'they finally got back to me and we overlooked the scope')).toEqual(['finally', 'get back to sb', 'overlook', 'scope'])
  })
})

describe('catch', () => {
  it('offers the most recent unknown words with meanings', () => {
    const idx = new VocabIndex(demoFr.vocab, 'fr')
    const lex = new Lexicon(demoFr.lexicon, 'fr')
    const sentence = "D'ailleurs, il y a peut-être une grève des contrôleurs ce week-end"
    const heard = tokenize(sentence, 'fr').map((token, i) => ({ token, sentence, context: sentence, at: i }))
    const c = pickCandidates(heard, idx, lex, 'fr')
    expect(c.map(x => x.lemma)).toEqual(['week-end', 'contrôleur', 'grève'])
    expect(c[1].meaning).toBe('ticket inspector')
  })
})

describe('captions', () => {
  it('read like prose, with no marks on saved words', () => {
    const session = new Session(new VocabIndex(demoFr.vocab, 'fr'), new Lexicon(demoFr.lexicon, 'fr'))
    session.onFinal('le train part du quai numéro sept')
    session.onPartial("ne sois pas en retard sinon tu vas manquer")
    expect(session.captionText()).toBe('Le train part du quai numéro sept. Ne sois pas en retard sinon tu vas manquer')
    session.onFinal('on se retrouve à la gare vers neuf h d\'accord')
    session.onFinal('le train part du quai n° sept')
    expect(session.captionText(100)).toBe("On se retrouve à la gare vers neuf heures d'accord. Le train part du quai numéro sept.")
    const en = new Session(new VocabIndex(demoEn.vocab, 'en'), new Lexicon(demoEn.lexicon, 'en'))
    en.onFinal("so i had to reach out to their support team")
    expect(en.captionText()).toBe('So I had to reach out to their support team.')
  })
})

describe('caption pages', () => {
  // A page of two lines of 30 characters, wrapped at spaces.
  const fits = (text: string) => {
    let lines = 1
    let width = 0
    for (const word of text.split(' ')) {
      if (width && width + 1 + word.length > 30) {
        lines++
        width = word.length
      } else width += (width ? 1 : 0) + word.length
    }
    return lines <= 2
  }
  const fresh = () => new Session(new VocabIndex(demoFr.vocab, 'fr'), new Lexicon(demoFr.lexicon, 'fr'))

  it('fill in order and never move what is already there', () => {
    const s = fresh()
    s.onFinal('le train part du quai sept')
    expect(s.captionPage(fits)).toBe('Le train part du quai sept.')
    s.onPartial('ne sois pas')
    expect(s.captionPage(fits)).toBe('Le train part du quai sept. Ne sois pas')
  })

  it('start a new page with the sentence that did not fit', () => {
    const s = fresh()
    s.onFinal('le train part du quai sept')
    s.onPartial('ne sois pas en retard sinon tu vas manquer')
    expect(s.captionPage(fits)).toBe('Ne sois pas en retard sinon tu vas manquer')
    s.onFinal('ne sois pas en retard sinon tu vas manquer')
    expect(s.captionPage(fits)).toBe('Ne sois pas en retard sinon tu vas manquer.')
    s.onPartial('on verra')
    expect(s.captionPage(fits)).toBe('Ne sois pas en retard sinon tu vas manquer. On verra')
    s.onPartial('on verra bien demain matin')
    expect(s.captionPage(fits)).toBe('On verra bien demain matin')
  })

  it('turn the page inside a sentence longer than a page', () => {
    const s = fresh()
    s.onPartial('ne sois pas en retard sinon tu vas manquer la correspondance et le suivant')
    expect(s.captionPage(fits)).toBe('et le suivant')
    s.onFinal('ne sois pas en retard sinon tu vas manquer la correspondance et le suivant part demain')
    expect(s.captionPage(fits)).toBe('et le suivant part demain.')
  })
})

describe('Worden import', () => {
  it('keeps only known states and plain strings', async () => {
    const { parseWordenExport } = await import('../src/app/worden')
    const words = parseWordenExport(
      JSON.stringify([
        { word: 'le quai', meaning: 'platform', status: 'due' },
        { word: 'bref', meaning: 42, status: '" onmouseover="alert(1)', known: true },
        { word: '  ' },
      ]),
      'fr',
    )
    expect(words.map(w => [w.word, w.meaning, w.status])).toEqual([
      ['le quai', 'platform', 'due'],
      ['bref', '', 'known'],
    ])
  })
})

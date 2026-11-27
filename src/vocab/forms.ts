import type { Lang } from './types'
import { tokenize } from './normalize'

/*
 * Turns a saved headword into every surface form we expect to hear.
 * "prévoir" gives "prévois", "prévoit", "prévu"…; "reach out" gives
 * "reached out", "reaching out"… Over-generation is fine: a wrong form
 * almost never occurs in real speech, a missing one means a missed pop.
 */

const FR_ARTICLES = ['de la ', "de l'", 'le ', 'la ', 'les ', "l'", 'un ', 'une ', 'des ', 'du ']
const EN_ARTICLES = ['the ', 'a ', 'an ', 'to ']
const PLACEHOLDERS =
  /\b(qqch|qqn|quelque chose|quelqu'un|sth|smth|sb|smb|something|someone|somebody|one's|oneself)\b/giu

export function headwordVariants(word: string, lang: Lang): string[] {
  const cleaned = word
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(PLACEHOLDERS, ' ')
  const alts = cleaned.split(/\s*(?:\/|;|,|\bor\b|\bou\b)\s*/u)
  const out = new Set<string>()
  for (let alt of alts) {
    alt = alt.replace(/\s+/g, ' ').trim()
    if (!alt) continue
    const articles = lang === 'fr' ? FR_ARTICLES : EN_ARTICLES
    for (const art of articles) {
      if (alt.startsWith(art) && alt.length > art.length + 1) {
        alt = alt.slice(art.length).trim()
        break
      }
    }
    if (lang === 'fr') {
      if (alt.startsWith('se ')) alt = alt.slice(3)
      else if (alt.startsWith("s'")) alt = alt.slice(2)
    }
    if (alt) out.add(alt)
  }
  return [...out]
}

// ---------- French ----------

type Paradigm = [suffix: string, forms: string[]]

// Irregular verbs, matched by suffix so compounds work too (comprendre, devenir…).
const FR_IRREGULAR: Paradigm[] = [
  ['être', ['suis', 'es', 'est', 'sommes', 'êtes', 'sont', 'étais', 'était', 'étions', 'étiez', 'étaient', 'serai', 'sera', 'serons', 'seront', 'serais', 'serait', 'seraient', 'été', 'sois', 'soit', 'soient', 'étant']],
  ['avoir', ['ai', 'as', 'a', 'avons', 'avez', 'ont', 'avais', 'avait', 'avions', 'aviez', 'avaient', 'aurai', 'aura', 'aurons', 'auront', 'aurais', 'aurait', 'auraient', 'eu', 'aie', 'ait', 'aient', 'ayant']],
  ['aller', ['vais', 'vas', 'va', 'allons', 'allez', 'vont', 'allais', 'allait', 'allaient', 'irai', 'ira', 'irons', 'iront', 'irais', 'irait', 'allé', 'allée', 'allés', 'allées', 'aille', 'allant']],
  ['faire', ['fais', 'fait', 'faisons', 'faites', 'font', 'faisais', 'faisait', 'faisaient', 'ferai', 'fera', 'ferons', 'feront', 'ferais', 'ferait', 'faite', 'faits', 'fasse', 'faisant']],
  ['dire', ['dis', 'dit', 'disons', 'dites', 'disent', 'disais', 'disait', 'disaient', 'dirai', 'dira', 'diront', 'dirais', 'dirait', 'dite', 'dits', 'dise', 'disant']],
  ['prendre', ['prends', 'prend', 'prenons', 'prenez', 'prennent', 'prenais', 'prenait', 'prenaient', 'prendrai', 'prendra', 'prendront', 'prendrais', 'prendrait', 'pris', 'prise', 'prises', 'prenne', 'prennes', 'prenant']],
  ['venir', ['viens', 'vient', 'venons', 'venez', 'viennent', 'venais', 'venait', 'venaient', 'viendrai', 'viendra', 'viendront', 'viendrais', 'viendrait', 'venu', 'venue', 'venus', 'venues', 'vienne', 'venant']],
  ['tenir', ['tiens', 'tient', 'tenons', 'tenez', 'tiennent', 'tenais', 'tenait', 'tiendrai', 'tiendra', 'tenu', 'tenue', 'tienne', 'tenant']],
  ['mettre', ['mets', 'met', 'mettons', 'mettez', 'mettent', 'mettais', 'mettait', 'mettrai', 'mettra', 'mis', 'mise', 'mises', 'mette', 'mettant']],
  ['prévoir', ['prévois', 'prévoit', 'prévoyons', 'prévoyez', 'prévoient', 'prévoyais', 'prévoyait', 'prévoirai', 'prévoira', 'prévoiront', 'prévu', 'prévue', 'prévus', 'prévues', 'prévoie', 'prévoyant']],
  ['voir', ['vois', 'voit', 'voyons', 'voyez', 'voient', 'voyais', 'voyait', 'verrai', 'verra', 'verront', 'verrais', 'verrait', 'vu', 'vue', 'vus', 'vues', 'voie', 'voyant']],
  ['pouvoir', ['peux', 'peut', 'pouvons', 'pouvez', 'peuvent', 'pouvais', 'pouvait', 'pourrai', 'pourra', 'pourront', 'pourrais', 'pourrait', 'pu', 'puisse', 'pouvant']],
  ['vouloir', ['veux', 'veut', 'voulons', 'voulez', 'veulent', 'voulais', 'voulait', 'voudrai', 'voudra', 'voudrais', 'voudrait', 'voulu', 'veuille', 'voulant']],
  ['devoir', ['dois', 'doit', 'devons', 'devez', 'doivent', 'devais', 'devait', 'devrai', 'devra', 'devrais', 'devrait', 'dû', 'due', 'doive', 'devant']],
  ['recevoir', ['reçois', 'reçoit', 'recevons', 'recevez', 'reçoivent', 'recevais', 'recevait', 'recevrai', 'recevra', 'reçu', 'reçue', 'reçoive', 'recevant']],
  ['savoir', ['sais', 'sait', 'savons', 'savez', 'savent', 'savais', 'savait', 'saurai', 'saura', 'saurais', 'saurait', 'su', 'sache', 'sachant']],
  ['falloir', ['faut', 'fallait', 'faudra', 'faudrait', 'fallu', 'faille']],
  ['valoir', ['vaux', 'vaut', 'valons', 'valez', 'valent', 'valait', 'vaudra', 'vaudrait', 'valu', 'vaille']],
  ['partir', ['pars', 'part', 'partons', 'partez', 'partent', 'partais', 'partait', 'partirai', 'partira', 'parti', 'partie', 'partis', 'parties', 'parte', 'partant']],
  ['sortir', ['sors', 'sort', 'sortons', 'sortez', 'sortent', 'sortais', 'sortait', 'sortirai', 'sortira', 'sorti', 'sortie', 'sortis', 'sorte', 'sortant']],
  ['dormir', ['dors', 'dort', 'dormons', 'dormez', 'dorment', 'dormais', 'dormait', 'dormirai', 'dormi', 'dorme', 'dormant']],
  ['sentir', ['sens', 'sent', 'sentons', 'sentez', 'sentent', 'sentais', 'sentait', 'sentirai', 'senti', 'sentie', 'sente', 'sentant']],
  ['servir', ['sers', 'sert', 'servons', 'servez', 'servent', 'servais', 'servait', 'servirai', 'servi', 'servie', 'serve', 'servant']],
  ['vrir', ['vre', 'vres', 'vrons', 'vrez', 'vrent', 'vrais', 'vrait', 'vrirai', 'vrira', 'vert', 'verte', 'verts', 'vertes', 'vrant']],
  ['frir', ['fre', 'fres', 'frons', 'frez', 'frent', 'frais', 'frait', 'frirai', 'frira', 'fert', 'ferte', 'ferts', 'frant']],
  ['connaître', ['connais', 'connaît', 'connaissons', 'connaissez', 'connaissent', 'connaissais', 'connaissait', 'connaîtrai', 'connu', 'connue', 'connaisse', 'connaissant']],
  ['boire', ['bois', 'boit', 'buvons', 'buvez', 'boivent', 'buvais', 'buvait', 'boirai', 'bu', 'bue', 'boive', 'buvant']],
  ['croire', ['crois', 'croit', 'croyons', 'croyez', 'croient', 'croyais', 'croyait', 'croirai', 'cru', 'crue', 'croie', 'croyant']],
  ['écrire', ['écris', 'écrit', 'écrivons', 'écrivez', 'écrivent', 'écrivais', 'écrivait', 'écrirai', 'écrite', 'écrits', 'écrive', 'écrivant']],
  ['lire', ['lis', 'lit', 'lisons', 'lisez', 'lisent', 'lisais', 'lisait', 'lirai', 'lu', 'lue', 'lise', 'lisant']],
  ['vivre', ['vis', 'vit', 'vivons', 'vivez', 'vivent', 'vivais', 'vivait', 'vivrai', 'vécu', 'vécue', 'vive', 'vivant']],
  ['suivre', ['suis', 'suit', 'suivons', 'suivez', 'suivent', 'suivais', 'suivait', 'suivrai', 'suivi', 'suivie', 'suive', 'suivant']],
  ['courir', ['cours', 'court', 'courons', 'courez', 'courent', 'courais', 'courait', 'courrai', 'couru', 'coure', 'courant']],
  ['rire', ['ris', 'rit', 'rions', 'riez', 'rient', 'riais', 'riait', 'rirai', 'ri', 'rie', 'riant']],
  ['plaire', ['plais', 'plaît', 'plaisons', 'plaisez', 'plaisent', 'plaisait', 'plaira', 'plu', 'plaise', 'plaisant']],
  ['uire', ['uis', 'uit', 'uisons', 'uisez', 'uisent', 'uisais', 'uisait', 'uirai', 'uira', 'uite', 'uits', 'uise', 'uisant']],
  ['indre', ['ins', 'int', 'ignons', 'ignez', 'ignent', 'ignais', 'ignait', 'indrai', 'indra', 'inte', 'ints', 'igne', 'ignant']],
  ['attre', ['ats', 'at', 'attons', 'attez', 'attent', 'attais', 'attait', 'attrai', 'attu', 'attue', 'atte', 'attant']],
]

const FR_ER = ['er', 'e', 'es', 'ent', 'ons', 'ez', 'ais', 'ait', 'aient', 'ions', 'iez', 'a', 'ai', 'èrent', 'erai', 'eras', 'era', 'erons', 'erez', 'eront', 'erais', 'erait', 'erions', 'eriez', 'eraient', 'é', 'ée', 'és', 'ées', 'ant']
const FR_IR = ['ir', 'is', 'it', 'issons', 'issez', 'issent', 'issais', 'issait', 'issaient', 'issions', 'issiez', 'irai', 'iras', 'ira', 'irons', 'irez', 'iront', 'irais', 'irait', 'i', 'ie', 'ies', 'issant', 'isse']
const FR_RE = ['re', 's', '', 'ons', 'ez', 'ent', 'ais', 'ait', 'aient', 'rai', 'ra', 'ront', 'rais', 'rait', 'u', 'ue', 'us', 'ues', 'ant', 'e']

// Longest suffix first, so "savoir" wins over "avoir" and "prévoir" over "voir".
FR_IRREGULAR.sort((a, b) => b[0].length - a[0].length)
const FR_WHOLE_WORD_ONLY = new Set(['être', 'avoir', 'aller', 'falloir'])
const FR_ENDINGS = new Set(['vrir', 'frir', 'uire', 'indre', 'attre'])
const FR_LONG_PREFIXES = new Set(['main', 'entre', 'contre', 'satis', 'inter', 'sous', 'trans', 'pour'])

function frVerbForms(w: string): string[] {
  for (const [suffix, forms] of FR_IRREGULAR) {
    if (!w.endsWith(suffix)) continue
    const prefix = w.slice(0, w.length - suffix.length)
    if (prefix) {
      // "installer" is not a form of "aller"; "maintenir" is a form of "tenir".
      if (FR_WHOLE_WORD_ONLY.has(suffix)) continue
      if (!FR_ENDINGS.has(suffix) && prefix.length > 3 && !FR_LONG_PREFIXES.has(prefix)) continue
    }
    return [w, ...forms.map(f => prefix + f)]
  }
  const out: string[] = []
  if (w.endsWith('er') && w.length > 3) {
    const stem = w.slice(0, -2)
    for (const s of FR_ER) {
      let st = stem
      if (/^[aoâ]/.test(s) && stem.endsWith('g')) st = stem + 'e'
      if (/^[aoâ]/.test(s) && stem.endsWith('c')) st = stem.slice(0, -1) + 'ç'
      out.push(st + s)
    }
    // acheter → achète, préférer → préfère, payer → paie, appeler → appelle
    const m = stem.match(/^(.*)[eé]([^aeiouyéè]+)$/)
    if (m) {
      const grave = `${m[1]}è${m[2]}`
      for (const s of ['e', 'es', 'ent', 'erai', 'era', 'eront', 'erais', 'erait']) out.push(grave + s)
    }
    if (/(el|et)$/.test(stem)) {
      const dbl = stem + stem.slice(-1)
      for (const s of ['e', 'es', 'ent', 'erai', 'era', 'erait']) out.push(dbl + s)
    }
    if (stem.endsWith('y')) {
      const ie = stem.slice(0, -1) + 'i'
      for (const s of ['e', 'es', 'ent', 'erai', 'era', 'erait']) out.push(ie + s)
    }
  } else if (w.endsWith('ir') && w.length > 3) {
    const stem = w.slice(0, -2)
    for (const s of FR_IR) out.push(stem + s)
  } else if (w.endsWith('re') && w.length > 4) {
    const stem = w.slice(0, -2)
    for (const s of FR_RE) out.push(stem + s)
  }
  return out
}

function frNominalForms(w: string): string[] {
  const out = [w]
  if (/[sxz]$/.test(w)) return out
  out.push(w + 's', w + 'e', w + 'es')
  if (w.endsWith('al')) out.push(w.slice(0, -2) + 'aux', w + 'e', w + 'es')
  if (w.endsWith('ail')) out.push(w.slice(0, -3) + 'aux')
  if (w.endsWith('eau') || w.endsWith('eu') || w.endsWith('ou')) out.push(w + 'x')
  if (w.endsWith('eux')) out.push(w.slice(0, -1) + 'se', w.slice(0, -1) + 'ses')
  if (w.endsWith('if')) out.push(w.slice(0, -1) + 've', w.slice(0, -1) + 'ves')
  if (w.endsWith('er')) out.push(w.slice(0, -2) + 'ère', w.slice(0, -2) + 'ères')
  if (/(el|en|on|et|il)$/.test(w)) out.push(w + w.slice(-1) + 'e', w + w.slice(-1) + 'es')
  if (w.endsWith('eur')) out.push(w.slice(0, -1) + 'se', w.slice(0, -1) + 'ses', w.slice(0, -3) + 'rice', w.slice(0, -3) + 'rices')
  if (w.endsWith('e')) out.push(w.slice(0, -1) + 'es')
  return out
}

function frWordForms(w: string): string[] {
  if (w.includes("'") || w.length <= 2) return [w]
  return [...new Set([...frNominalForms(w), ...frVerbForms(w)])]
}

// ---------- English ----------

const EN_IRREGULAR: Record<string, string[]> = {
  be: ['am', 'is', 'are', 'was', 'were', 'been', 'being'],
  have: ['has', 'had', 'having'],
  do: ['does', 'did', 'done', 'doing'],
  go: ['goes', 'went', 'gone', 'going'],
  get: ['gets', 'got', 'gotten', 'getting'],
  give: ['gives', 'gave', 'given', 'giving'],
  take: ['takes', 'took', 'taken', 'taking'],
  make: ['makes', 'made', 'making'],
  come: ['comes', 'came', 'coming'],
  see: ['sees', 'saw', 'seen', 'seeing'],
  run: ['runs', 'ran', 'running'],
  put: ['puts', 'putting'],
  keep: ['keeps', 'kept', 'keeping'],
  bring: ['brings', 'brought', 'bringing'],
  think: ['thinks', 'thought', 'thinking'],
  catch: ['catches', 'caught', 'catching'],
  buy: ['buys', 'bought', 'buying'],
  find: ['finds', 'found', 'finding'],
  tell: ['tells', 'told', 'telling'],
  say: ['says', 'said', 'saying'],
  write: ['writes', 'wrote', 'written', 'writing'],
  know: ['knows', 'knew', 'known', 'knowing'],
  hold: ['holds', 'held', 'holding'],
  leave: ['leaves', 'left', 'leaving'],
  set: ['sets', 'setting'],
  cut: ['cuts', 'cutting'],
  let: ['lets', 'letting'],
  fall: ['falls', 'fell', 'fallen', 'falling'],
  break: ['breaks', 'broke', 'broken', 'breaking'],
  speak: ['speaks', 'spoke', 'spoken', 'speaking'],
  stand: ['stands', 'stood', 'standing'],
  understand: ['understands', 'understood', 'understanding'],
  meet: ['meets', 'met', 'meeting'],
  pay: ['pays', 'paid', 'paying'],
  lay: ['lays', 'laid', 'laying'],
  send: ['sends', 'sent', 'sending'],
  spend: ['spends', 'spent', 'spending'],
  build: ['builds', 'built', 'building'],
  lose: ['loses', 'lost', 'losing'],
  feel: ['feels', 'felt', 'feeling'],
  sell: ['sells', 'sold', 'selling'],
  teach: ['teaches', 'taught', 'teaching'],
  seek: ['seeks', 'sought', 'seeking'],
  fight: ['fights', 'fought', 'fighting'],
  throw: ['throws', 'threw', 'thrown', 'throwing'],
  grow: ['grows', 'grew', 'grown', 'growing'],
  draw: ['draws', 'drew', 'drawn', 'drawing'],
  drive: ['drives', 'drove', 'driven', 'driving'],
  ride: ['rides', 'rode', 'ridden', 'riding'],
  rise: ['rises', 'rose', 'risen', 'rising'],
  choose: ['chooses', 'chose', 'chosen', 'choosing'],
  wear: ['wears', 'wore', 'worn', 'wearing'],
  bear: ['bears', 'bore', 'borne', 'bearing'],
  forget: ['forgets', 'forgot', 'forgotten', 'forgetting'],
  begin: ['begins', 'began', 'begun', 'beginning'],
  shut: ['shuts', 'shutting'],
  hit: ['hits', 'hitting'],
  sit: ['sits', 'sat', 'sitting'],
  win: ['wins', 'won', 'winning'],
  lead: ['leads', 'led', 'leading'],
  mean: ['means', 'meant', 'meaning'],
  deal: ['deals', 'dealt', 'dealing'],
  stick: ['sticks', 'stuck', 'sticking'],
  hang: ['hangs', 'hung', 'hanging'],
}

const VOWELS = 'aeiou'

function enThirdPerson(w: string): string {
  if (/(s|x|z|ch|sh|o)$/.test(w)) return w + 'es'
  if (/[^aeiou]y$/.test(w)) return w.slice(0, -1) + 'ies'
  return w + 's'
}

function isShortCvc(w: string): boolean {
  // stop, plan, wrap: one vowel group ending in a single consonant
  return /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(w)
}

function enVerbForms(w: string): string[] {
  if (EN_IRREGULAR[w]) return [w, ...EN_IRREGULAR[w]]
  const out = [w, enThirdPerson(w)]
  if (w.endsWith('e')) out.push(w + 'd')
  else if (/[^aeiou]y$/.test(w)) out.push(w.slice(0, -1) + 'ied')
  else if (isShortCvc(w)) out.push(w + w.slice(-1) + 'ed')
  else out.push(w + 'ed')
  if (w.endsWith('ie')) out.push(w.slice(0, -2) + 'ying')
  else if (w.endsWith('e') && !/(ee|ye|oe)$/.test(w)) out.push(w.slice(0, -1) + 'ing')
  else if (isShortCvc(w)) out.push(w + w.slice(-1) + 'ing')
  else out.push(w + 'ing')
  // overlook / overcome style prefixes over irregular stems
  for (const prefix of ['over', 'under', 'out', 'with', 'for', 'mis', 're']) {
    const rest = w.slice(prefix.length)
    if (w.startsWith(prefix) && EN_IRREGULAR[rest]) out.push(...EN_IRREGULAR[rest].map(f => prefix + f))
  }
  return out
}

function enNounForms(w: string): string[] {
  const out = [w, enThirdPerson(w)]
  if (/[^f]f$/.test(w)) out.push(w.slice(0, -1) + 'ves')
  if (w.endsWith('fe')) out.push(w.slice(0, -2) + 'ves')
  return out
}

function enWordForms(w: string): string[] {
  if (w.length <= 2 || [...w].every(c => !VOWELS.includes(c))) return [w]
  return [...new Set([...enVerbForms(w), ...enNounForms(w)])]
}

const EN_PARTICLES = new Set(['up', 'out', 'off', 'on', 'back', 'down', 'in', 'over', 'away', 'through', 'around', 'along', 'about'])
const EN_OBJECTS = ['it', 'them', 'him', 'her', 'this', 'that', 'me', 'you', 'us']

// ---------- Public ----------

export function wordForms(w: string, lang: Lang): string[] {
  return lang === 'fr' ? frWordForms(w) : enWordForms(w)
}

/** All surface forms of a headword, as space-joined token strings. */
export function expandForms(headword: string, lang: Lang, extra: string[] = []): string[] {
  const out = new Set<string>()
  for (const variant of headwordVariants(headword, lang)) {
    const tokens = tokenize(variant, lang)
    if (tokens.length === 0) continue
    if (tokens.length === 1) {
      for (const f of wordForms(tokens[0], lang)) out.add(f)
      continue
    }
    out.add(tokens.join(' '))
    // Inflect the first word (verb phrases) and the last word (noun phrases).
    const [first, ...rest] = tokens
    for (const f of wordForms(first, lang)) out.add([f, ...rest].join(' '))
    const head = tokens.slice(0, -1)
    const last = tokens[tokens.length - 1]
    for (const f of wordForms(last, lang)) out.add([...head, f].join(' '))
    // Separable phrasal verbs: "pull it off", "give them up".
    if (lang === 'en' && tokens.length === 2 && EN_PARTICLES.has(rest[0])) {
      for (const f of wordForms(first, lang)) {
        for (const obj of EN_OBJECTS) out.add(`${f} ${obj} ${rest[0]}`)
      }
    }
  }
  for (const e of extra) {
    const t = tokenize(e, lang)
    if (t.length) out.add(t.join(' '))
  }
  return [...out]
}

/**
 * Ton âge biologique estimé, avec la méthode de l'« âge effectif » (Spiegelhalter, 2016) :
 * à partir de 30 ans, chaque année de plus augmente le risque de mourir dans l'année d'environ 10 %. Une habitude
 * qui baisse ce risque de 10 % « vaut » donc à peu près un an de moins. Les effets viennent de grandes études publiées.
 *
 * C'est un ordre de grandeur pour suivre ta forme, pas un examen médical.
 */
import { aujourdhui, decaler } from './dates'
import { COOPER, profilDe, type Source } from './monde'
import type { Donnees } from './types'

export const FENETRE_AGE = 28
/** Plus bas affiché : avant 18 ans, un corps n'a pas fini de grandir, « plus jeune » ne veut plus rien dire */
export const AGE_MIN = 18
const MIN_JOURS = 7

export interface Facteur {
  id: 'vo2' | 'fc' | 'pas' | 'sommeil'; nom: string
  annees: number              // négatif : te rajeunit
  toi: string; repere: string; explication: string; source: Source
}
export interface AgeBio { reel: number; age: number; annees: number; plancher: boolean; facteurs: Facteur[]; manque: string[] }

export const METHODE: Source = { nom: 'Spiegelhalter, « How old are you, really? » (2016)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4974726' }
const KODAMA: Source = { nom: 'Kodama, 33 études (JAMA 2009)', url: 'https://pubmed.ncbi.nlm.nih.gov/19454641/' }
const ZHANG: Source = { nom: 'Zhang, 46 études (CMAJ 2016)', url: 'https://www.cmaj.ca/content/188/3/E53' }
const PALUCH: Source = { nom: 'Paluch, 15 études (Lancet Public Health 2022)', url: 'https://pubmed.ncbi.nlm.nih.gov/35247352/' }
const YIN: Source = { nom: 'Yin, courbe sommeil et mortalité (JAHA 2017)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5634263' }

const borne = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
const virgule = (x: number) => x.toFixed(1).replace('.', ',')
const hm = (min: number) => `${Math.floor(Math.round(min) / 60)} h ${String(Math.round(min) % 60).padStart(2, '0')}`
/** Un risque multiplié par r, traduit en années de vie (+10 % de risque = +1 an) */
const enAnnees = (risque: number) => Math.log(risque) / Math.log(1.1)

/** Risque selon les pas par jour, par rapport aux personnes qui marchent le moins (Paluch 2022) */
const PAS: [number, number][] = [[3553, 1], [5801, 0.6], [7842, 0.55], [10901, 0.47]]
function risquePas(pas: number) {
  const x = borne(pas, PAS[0][0], PAS[PAS.length - 1][0])
  const i = Math.max(1, PAS.findIndex(([p]) => x <= p))
  const [pa, ra] = PAS[i - 1], [pb, rb] = PAS[i]
  return ra + ((x - pa) / (pb - pa)) * (rb - ra)
}

/** Moyenne sur les 28 jours qui finissent à « fin » ; null s'il y a moins d'une semaine de mesures */
function moyenne(l: { jour: string; v: number | null | undefined }[], fin: string) {
  const v = l.filter((x) => x.jour > decaler(fin, -FENETRE_AGE) && x.jour <= fin && x.v != null).map((x) => x.v!)
  return v.length >= MIN_JOURS ? v.reduce((a, b) => a + b, 0) / v.length : null
}

/** null : il manque ton âge ou ton sexe (synchro), ou les deux mesures du cœur (VO2max et FC au repos) */
export function ageBiologique(d: Donnees, fin = aujourdhui()): AgeBio | null {
  const { sexe, age } = profilDe(d)
  if (!sexe || !age || age < AGE_MIN) return null
  const facteurs: Facteur[] = [], manque: string[] = []

  // La VO2max bouge lentement : la dernière mesure reste valable 6 mois
  const vo2 = (d.forme ?? []).filter((f) => f.vo2max && f.jour <= fin && f.jour > decaler(fin, -183)).sort((a, b) => a.jour.localeCompare(b.jour)).at(-1)?.vo2max
  if (vo2) {
    const [p40, p60] = COOPER[sexe].find(([max]) => age <= max)![1], ref = (p40 + p60) / 2
    // 1 MET = 3,5 ml/kg/min. Au-delà de 5 MET d'écart, les études ne disent plus grand-chose : on s'arrête là
    facteurs.push({ id: 'vo2', nom: 'VO2max', annees: enAnnees(0.87) * borne((vo2 - ref) / 3.5, -5, 5), toi: virgule(vo2), repere: `contre ${virgule(ref)} en moyenne à ton âge`,
      explication: 'Le meilleur indicateur connu : 13 % de risque de décès en moins pour chaque 3,5 points de VO2max. Elle monte avec les sorties longues et le fractionné.', source: KODAMA })
  } else manque.push('VO2max (une course en extérieur avec la montre)')

  // Cœur au repos et pas se recoupent avec la VO2max : quand elle est là, ils comptent pour moitié
  const poids = vo2 ? 0.5 : 1
  const fc = moyenne(d.recup.map((r) => ({ jour: r.jour, v: r.fc_repos_bpm })), fin)
  if (fc != null) {
    facteurs.push({ id: 'fc', nom: 'Cœur au repos', annees: poids * enAnnees(1.09) * ((borne(fc, 45, 100) - 65) / 10), toi: `${Math.round(fc)} bpm`, repere: 'contre 65 bpm en moyenne',
      explication: `9 % de risque de décès en plus pour chaque 10 battements de plus. Sous 45, on ne compte pas de bonus supplémentaire.${vo2 ? ' Compté pour moitié, car il se recoupe avec la VO2max.' : ''}`, source: ZHANG })
  } else manque.push('cœur au repos (7 nuits avec la montre)')
  if (!vo2 && fc == null) return null

  // La journée en cours n'est pas finie : ses pas ne comptent pas encore
  const pas = moyenne((d.activite_jour ?? []).filter((a) => a.jour < aujourdhui()).map((a) => ({ jour: a.jour, v: a.pas })), fin)
  if (pas != null) {
    facteurs.push({ id: 'pas', nom: 'Pas par jour', annees: poids * enAnnees(risquePas(pas) / risquePas(5141)), toi: Math.round(pas).toLocaleString('fr-FR'), repere: 'contre 5 100 en moyenne en France',
      explication: `Le risque baisse jusqu'à 8 000 à 10 000 pas par jour, puis se stabilise.${vo2 ? ' Compté pour moitié, car il se recoupe avec la VO2max.' : ''}`, source: PALUCH })
  } else manque.push('pas (7 jours avec la montre)')

  const nuit = moyenne(d.sommeil.map((s) => ({ jour: s.jour, v: s.duree_totale_min })), fin)
  if (nuit != null) {
    const h = nuit / 60
    facteurs.push({ id: 'sommeil', nom: 'Sommeil', annees: h < 7 ? enAnnees(1.06) * (7 - h) : h > 9 ? enAnnees(1.13) * (h - 9) : 0, toi: hm(nuit), repere: 'repère : entre 7 h et 9 h par nuit',
      explication: 'Le sommeil ne rajeunit pas : il évite de vieillir. 6 % de risque de décès en plus par heure sous 7 h. Au-delà de 9 h, le risque remonte aussi.', source: YIN })
  } else manque.push('sommeil (7 nuits avec la montre)')

  const annees = facteurs.reduce((t, f) => t + f.annees, 0)
  return { reel: age, age: Math.max(AGE_MIN, Math.round(age + annees)), annees, plancher: age + annees < AGE_MIN, facteurs, manque }
}

/** Ce qui a bougé depuis 28 jours, en années (négatif : tu as rajeuni). null si les mesures ne sont pas les mêmes. */
export function evolutionAge(d: Donnees, actuel: AgeBio): number | null {
  const avant = ageBiologique(d, decaler(aujourdhui(), -FENETRE_AGE))
  if (!avant || avant.facteurs.map((f) => f.id).join() !== actuel.facteurs.map((f) => f.id).join()) return null
  return actuel.annees - avant.annees
}


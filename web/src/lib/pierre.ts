/**
 * 💎 Ta pierre : l'état de l'app en un coup d'œil, du caillou brut à l'éclipse.
 *  - son grade : l'indice de tes 6 caractéristiques (28 derniers jours), donc elle se taille avec ce que tu fais vraiment
 *  - son astre : ta caractéristique la plus forte (« Émeraude Lunaire »)
 * Les trophées utilisent la même échelle : un grade par discipline.
 */
import { caracteristiques, FENETRE, rangGlobal, type Carac, type IdCarac } from './caracteristiques.js'
import { aujourdhui, decaler } from './dates.js'
import { GRADES } from './grades.js'
import type { Donnees } from './types.js'

export const ASTRES: Record<IdCarac, { nom: string; phrase: string }> = {
  force: { nom: 'Tellurique', phrase: 'Solide comme la terre : ta force passe devant.' },
  recup: { nom: 'Lunaire', phrase: 'Tu te recharges la nuit, et ça se voit.' },
  endurance: { nom: 'Cométaire', phrase: 'Toujours en mouvement, tu as du souffle.' },
  discipline: { nom: 'Polaire', phrase: 'Ton cap ne bouge pas : tu tiens.' },
  ambition: { nom: 'Stellaire', phrase: 'Tu vises haut, et tu avances étape par étape.' },
  vitalite: { nom: 'Solaire', phrase: 'Tu bouges toute la journée, ça rayonne.' },
}

export interface EtatPierre {
  stade: number; nom: string; couleur: string; indice: number
  astre: Carac; forte: Carac; faible: Carac; caracs: Carac[]
  suivant: { nom: string; couleur: string; reste: number } | null
  part: number          // 0 à 1 vers le grade suivant
}
export const titrePierre = (p: Pick<EtatPierre, 'nom' | 'astre'>) => `${p.nom} ${ASTRES[p.astre.id].nom}`

export function etatPierre(caracs: Carac[]): EtatPierre {
  const { indice, stade } = rangGlobal(caracs), g = GRADES[stade], s = GRADES[stade + 1]
  const tri = [...caracs].sort((a, b) => b.valeur - a.valeur)
  return {
    stade, nom: g.nom, couleur: g.couleur, indice, caracs, astre: tri[0], forte: tri[0], faible: tri[tri.length - 1],
    suivant: s ? { nom: s.nom, couleur: s.couleur, reste: s.min - indice } : null,
    part: s ? (indice - g.min) / (s.min - g.min) : 1,
  }
}
export const maPierre = (d: Donnees, fin = aujourdhui()) => etatPierre(caracteristiques(d, fin))

/* ---------- Son évolution ---------- */
export interface Instantane { jour: string; caracs: Carac[] }
/** Une photo de l'hexagone par semaine, de tes premières données à aujourd'hui (27 au maximum) */
export function evolution(d: Donnees): Instantane[] {
  const auj = aujourdhui()
  const premier = [d.recup, d.effort, d.sommeil, d.activites, d.seances, d.vie_suivi, d.journal]
    .flatMap((l) => l.map((x) => x.jour)).reduce((a, b) => (b < a ? b : a), auj)
  const jours: string[] = []
  // On laisse passer une semaine : avant, l'hexagone serait presque vide
  for (let j = auj; j >= decaler(premier, 7) && jours.length < 27; j = decaler(j, -7)) jours.unshift(j)
  return (jours.length ? jours : [auj]).map((jour) => ({ jour, caracs: caracteristiques(d, jour) }))
}
/** L'image intermédiaire entre deux photos (pour rejouer le film en continu) */
export function entreDeux(l: Instantane[], x: number): Instantane {
  const i = Math.min(l.length - 1, Math.max(0, Math.floor(x))), j = Math.min(l.length - 1, i + 1), t = x - i
  return { jour: l[t > 0.5 ? j : i].jour, caracs: l[i].caracs.map((c, k) => ({ ...c, valeur: Math.round(c.valeur + (l[j].caracs[k].valeur - c.valeur) * t) })) }
}

/* ---------- Sa voix ---------- */
const VIRAGE: Record<string, string> = {
  Quartz: 'je deviens translucide', Ambre: "je vire à l'ambre", Saphir: 'je vire au bleu', Émeraude: 'je vire au vert',
  Rubis: 'je vire au rouge', Diamant: 'je deviens transparente', Éclipse: 'je passe en éclipse',
}
export interface Contexte { heure: number; qcm: boolean; recup: number | null; faites: number; total: number; serie: number }
/** Ce qu'elle dit quand tu la touches : court, à la première personne, jamais de leçon */
export function paroles(p: EtatPierre, c: Contexte): string[] {
  const l: string[] = [], reste = c.total - c.faites
  if (c.heure >= 23 || c.heure < 5) l.push('Il est tard. Je brille mieux quand tu dors.')
  if (c.recup != null && c.recup < 50) l.push("Aujourd'hui on y va doux. Je ne tiens pas à me fêler.")
  if (c.recup != null && c.recup >= 80) l.push('Tu sens cette lumière ? On a de quoi pousser.')
  if (c.total > 0) l.push(reste === 0 ? 'Tout est fait. Regarde comme je brille.' : reste === 1 ? "Plus qu'une mission. Une seule." : `Il reste ${reste} missions. Chacune me fait un éclat.`)
  if (!c.qcm && c.heure >= 18) l.push('Raconte-moi ta journée, je me règle dessus.')
  if (p.suivant) l.push(`Encore ${p.suivant.reste} point${p.suivant.reste > 1 ? 's' : ''} et ${VIRAGE[p.suivant.nom]}.`)
  if (c.serie >= 3) l.push(`${c.serie} journées parfaites d'affilée. Tu ne me lâches pas.`)
  l.push(`Mon côté le plus terne : ${p.faible.nom.toLowerCase()}. On s'en occupe ?`)
  return l
}

/* ---------- Le plus haut grade déjà fêté (gardé sur le téléphone) ---------- */
const VU = 'garmin-coach-pierre'
export const gradeVu = (): number | null => { try { const t = localStorage.getItem(VU); return t == null ? null : +t } catch { return null } }
export const noterGrade = (stade: number) => { try { localStorage.setItem(VU, String(Math.max(stade, gradeVu() ?? 0))) } catch { /* rien */ } }
export { FENETRE }

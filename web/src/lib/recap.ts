/**
 * 📆 Le récap du mois : ton mois résumé en quelques écrans (comme le Wrapped de la semaine, en plus large),
 * avec l'évolution de ta fiche de personnage et un objectif pour le mois suivant.
 */
import { caracteristiques, objectifsRadar, rangGlobal, type Carac, type ObjectifRadar } from './caracteristiques'
import { aujourdhui, decaler } from './dates'
import { XP } from './gamification'
import type { Donnees } from './types'
import { finMois, historiqueJours } from './vie'

export const NOMS_MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
export const nomMois = (m: string) => NOMS_MOIS[+m.slice(5, 7) - 1]
/** « 2026-11 » → « 2026-10 » */
export const moisAvant = (m: string) => decaler(`${m}-01`, -1).slice(0, 7)
/** Le mois à montrer : le précédent (le mois en cours n'est pas fini) */
export const moisDuRecap = (jour = aujourdhui()) => moisAvant(jour.slice(0, 7))
/** Le récap s'ouvre tout seul les 3 premiers jours du mois */
export const recapDisponible = (jour = aujourdhui()) => +jour.slice(8, 10) <= 3

const moy = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null)
const REPOS = ['meditation', 'breathwork', 'walking', 'casual_walking']

function chiffres(d: Donnees, m: string, jours: ReturnType<typeof historiqueJours>) {
  const debut = `${m}-01`, fin = finMois(debut)
  const dans = (j: string) => j >= debut && j <= fin
  const seances = d.seances.filter((s) => dans(s.jour))
  const joursSeances = new Set(seances.map((s) => s.jour))
  const acts = d.activites.filter((a) => dans(a.jour) && !REPOS.includes(a.type))
  const seancesMontre = acts.filter((a) => a.type === 'strength_training' && !joursSeances.has(a.jour)).length
  const courses = acts.filter((a) => a.type.includes('running'))
  const km = courses.reduce((t, a) => t + (a.distance_km ?? 0), 0)
  const joursSport = new Set([...joursSeances, ...acts.map((a) => a.jour)]).size
  const recup = d.recup.filter((r) => dans(r.jour))
  const nuits = d.sommeil.filter((s) => dans(s.jour) && s.duree_totale_min)
  const qcm = new Set(d.journal.filter((q) => dans(q.jour)).map((q) => q.jour)).size
  const js = jours.filter((x) => dans(x.jour))
  // Records : meilleur du mois > meilleur d'avant
  const records: { exercice: string; valeur: number; unite: string; avant: number }[] = []
  for (const ex of new Set(d.progression.filter((p) => dans(p.jour)).map((p) => p.exercice))) {
    const l = d.progression.filter((p) => p.exercice === ex)
    const avant = Math.max(0, ...l.filter((p) => p.jour < debut).map((p) => p.valeur))
    const ce = Math.max(...l.filter((p) => dans(p.jour)).map((p) => p.valeur))
    if (avant > 0 && ce > avant) records.push({ exercice: ex, valeur: ce, unite: l[0].unite, avant })
  }
  records.sort((a, b) => b.valeur / b.avant - a.valeur / a.avant)
  let serie = 0, meilleureSerie = 0
  js.forEach((x) => { serie = x.score === 1 ? serie + 1 : 0; meilleureSerie = Math.max(meilleureSerie, serie) })
  const xpVie = js.reduce((t, x) => t + x.gain - x.perte, 0)
  const xpSport = Math.round(seances.length * XP.seance + seancesMontre * XP.seanceMontre + qcm * XP.qcm + km * XP.km + records.length * XP.record)
  return {
    debut, fin, joursSport, seances: seances.length + seancesMontre, courses: courses.length, km, records, qcm,
    recupMoy: moy(recup.map((r) => r.score)), verts: recup.filter((r) => r.couleur === '🟢').length, joursRecup: recup.length,
    sommeilMoy: moy(nuits.map((n) => n.duree_totale_min!)),
    plusLongue: [...nuits].sort((a, b) => b.duree_totale_min! - a.duree_totale_min!)[0] ?? null,
    missions: moy(js.map((x) => x.score)), parfaites: js.filter((x) => x.score === 1).length, meilleureSerie, xp: xpSport + xpVie,
  }
}

export interface Recap {
  mois: string; nom: string; annee: string; enCours: boolean
  ce: ReturnType<typeof chiffres>; avant: ReturnType<typeof chiffres>
  caracs: { apres: Carac[]; avant: Carac[]; indice: number; indiceAvant: number; rang: string; couleurRang: string }
  meilleurJour: { jour: string; pourquoi: string } | null
  titre: { emoji: string; nom: string; phrase: string }
  objectif: ObjectifRadar | null
}

export function recap(d: Donnees, m = moisDuRecap()): Recap {
  const jours = historiqueJours(d)
  const ce = chiffres(d, m, jours), avant = chiffres(d, moisAvant(m), jours)
  const finFiche = ce.fin < aujourdhui() ? ce.fin : aujourdhui()
  const apres = caracteristiques(d, finFiche, jours), cAvant = caracteristiques(d, decaler(ce.debut, -1), jours)
  const g = rangGlobal(apres), gAvant = rangGlobal(cAvant)

  // Ton plus beau jour : récup + missions + entraînement
  const recupLe = new Map(d.recup.map((r) => [r.jour, r.score]))
  const missionsLe = new Map(jours.map((x) => [x.jour, x.score]))
  const sportLe = new Set([...d.seances.map((s) => s.jour), ...d.activites.filter((a) => !REPOS.includes(a.type)).map((a) => a.jour)])
  let meilleurJour: Recap['meilleurJour'] = null, top = 0
  for (let j = ce.debut; j <= finFiche; j = decaler(j, 1)) {
    const r = recupLe.get(j), mi = missionsLe.get(j), s = sportLe.has(j)
    const note = (r ?? 50) + (mi ?? 0) * 60 + (s ? 30 : 0)
    if (note > top) {
      top = note
      meilleurJour = { jour: j, pourquoi: [r != null && `récup ${r} %`, mi != null && `${Math.round(mi * 100)} % des missions`, s && 'entraînement fait'].filter(Boolean).join(' · ') }
    }
  }
  const objectif = objectifsRadar(d, apres)[0] ?? null
  return {
    mois: m, nom: nomMois(m), annee: m.slice(0, 4), enCours: ce.fin >= aujourdhui(), ce, avant,
    caracs: { apres, avant: cAvant, indice: g.indice, indiceAvant: gAvant.indice, rang: g.rang.nom, couleurRang: g.rang.couleur },
    meilleurJour, titre: titreDuMois(ce, g.indice - gAvant.indice), objectif,
  }
}

function titreDuMois(c: ReturnType<typeof chiffres>, progresIndice: number): Recap['titre'] {
  const candidats: [number, Recap['titre']][] = [
    [c.joursSport >= 16 ? c.joursSport / 2 : 0, { emoji: '🦾', nom: 'Le mois de fer', phrase: `${c.joursSport} jours d'entraînement. Ce mois-ci, le repos a dû prendre rendez-vous.` }],
    [c.records.length * 2, { emoji: '🏆', nom: 'Le mois des records', phrase: `${c.records.length} record${c.records.length > 1 ? 's' : ''} sur le mois. Ta courbe ne regarde que vers le haut.` }],
    [c.km >= 60 ? c.km / 8 : 0, { emoji: '🛣️', nom: 'Le mois du bitume', phrase: `${Math.round(c.km)} km avalés. Tes chaussures ont mérité des vacances.` }],
    [c.parfaites >= 10 ? c.parfaites / 1.5 : 0, { emoji: '✨', nom: 'Le mois parfait', phrase: `${c.parfaites} journées parfaites. La discipline, c'est toi.` }],
    [progresIndice >= 5 ? progresIndice : 0, { emoji: '📈', nom: 'Le mois de la montée', phrase: `+${progresIndice} d'indice sur ta fiche. Tu n'es plus le même qu'il y a un mois.` }],
    [(c.recupMoy ?? 0) >= 65 ? 6 : 0, { emoji: '💚', nom: 'Le mois serein', phrase: 'Récup au vert, corps reposé : la base de tout le reste.' }],
  ]
  const t = candidats.sort((a, b) => b[0] - a[0])[0]
  return t[0] > 0 ? t[1] : { emoji: '🧱', nom: 'Le mois des fondations', phrase: 'Pas le plus spectaculaire, mais tout ce qui est construit ce mois-ci reste.' }
}

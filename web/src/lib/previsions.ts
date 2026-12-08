/**
 * Prévisions de tes perfs : « à ce rythme, tu en seras où ? »
 *
 *  - Calisthénie : tendance (régression linéaire) de tes séances des 90 derniers jours.
 *    On en déduit ta valeur probable dans 4 semaines et la date du prochain cap rond (10 s, 15 s…).
 *    Si la tendance est plate ou en baisse sur 4 séances ou plus : on parle de plateau.
 *  - Course : temps estimés sur 5 km, 10 km, semi et marathon (formule de Riegel) à partir
 *    de ta meilleure sortie récente, et comparaison avec l'estimation d'il y a un mois.
 * Ce sont des projections de tendance, pas des promesses : la progression ralentit en général avec le niveau.
 */
import { aujourdhui, decaler } from './dates'
import type { Activite, Donnees, Progression } from './types'

const JOUR = 86400000
const t = (jour: string) => new Date(jour + 'T12:00').getTime()
export const TYPES_COURSE = ['running', 'treadmill_running', 'trail_running', 'track_running']

/** Caps « ronds » visés selon l'unité */
const CAPS: Record<string, number[]> = {
  s: [3, 5, 8, 10, 12, 15, 20, 25, 30, 40, 45, 60, 75, 90, 120, 150, 180],
  reps: [3, 5, 8, 10, 12, 15, 20, 25, 30, 35, 40, 50, 60, 75, 100],
  kg: [5, 10, 15, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100, 120, 140],
}
const prochainCap = (record: number, unite: string) =>
  (CAPS[unite] ?? CAPS.reps).find((c) => c > record) ?? Math.ceil((record * 1.2) / 10) * 10

export interface PrevisionExercice {
  record: number
  parSemaine: number              // progression par semaine (unité/semaine)
  dans4Semaines: number | null    // valeur probable dans 4 semaines (null si tendance non exploitable)
  cap: number                     // prochain cap visé
  dateCap: string | null          // date estimée du cap
  plateau: number                 // nombre de séances sans progrès (0 si ça avance)
  fiabilite: 'bonne' | 'moyenne' | 'faible'
}

/** Prévision pour un exercice (liste triée par date) */
export function previsionExercice(liste: Progression[], jour = aujourdhui()): PrevisionExercice | null {
  if (!liste.length) return null
  const unite = liste[0].unite
  const record = Math.max(...liste.map((p) => p.valeur))
  const recents = liste.filter((p) => p.jour >= decaler(jour, -90) && p.note !== 'point de départ' && p.note !== 'recalage')
  const base = recents.length >= 3 ? recents : liste.filter((p) => p.jour >= decaler(jour, -90))
  const cap = prochainCap(record, unite)
  // Séances depuis le dernier record
  const iRecord = liste.findIndex((p) => p.valeur === record)
  const plateau = liste.length - 1 - iRecord

  if (base.length < 3 || t(base.at(-1)!.jour) - t(base[0].jour) < 10 * JOUR)
    return { record, parSemaine: 0, dans4Semaines: null, cap, dateCap: null, plateau, fiabilite: 'faible' }
  const xs = base.map((p) => (t(p.jour) - t(base[0].jour)) / JOUR), ys = base.map((p) => p.valeur)
  const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length
  const sxx = xs.reduce((s, x) => s + (x - mx) ** 2, 0), syy = ys.reduce((s, y) => s + (y - my) ** 2, 0)
  const sxy = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0)
  const pente = sxx ? sxy / sxx : 0                              // unité par jour
  const r = sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0
  const xAuj = (t(jour) - t(base[0].jour)) / JOUR
  const ligneAuj = my + pente * (xAuj - mx)
  const fiabilite = base.length >= 5 && r >= 0.6 ? 'bonne' : r >= 0.3 ? 'moyenne' : 'faible'
  if (pente <= 0) return { record, parSemaine: pente * 7, dans4Semaines: null, cap, dateCap: null, plateau: Math.max(plateau, 1), fiabilite }

  // Point de départ : ta tendance d'aujourd'hui. Si ton record est au-dessus, on le crédite (jusqu'à 2 semaines d'avance).
  const depart = Math.max(ligneAuj, Math.min(record, ligneAuj + pente * 14))
  const dans4Semaines = Math.max(record, depart + pente * 28)
  const jours = Math.min(365, Math.max(7, Math.round((cap - depart) / pente)))
  return { record, parSemaine: pente * 7, dans4Semaines, cap, dateCap: decaler(jour, jours), plateau, fiabilite }
}

// --- Course
export interface PrevisionCourse {
  distances: { nom: string; km: number; minutes: number; ilYAUnMois: number | null }[]
  depuis: Activite
}
const DISTANCES = [{ nom: '5 km', km: 5 }, { nom: '10 km', km: 10 }, { nom: 'Semi', km: 21.0975 }, { nom: 'Marathon', km: 42.195 }]
const riegel = (a: Activite, km: number) => a.duree_min! * (km / a.distance_km!) ** 1.06

/** Ta meilleure sortie (celle qui prédit le meilleur 10 km) sur les 90 jours avant `jour` */
function meilleureSortie(d: Donnees, jour: string) {
  const runs = d.activites.filter((a) => TYPES_COURSE.includes(a.type) && (a.distance_km ?? 0) >= 3 && a.duree_min
    && a.jour <= jour && a.jour >= decaler(jour, -90))
  return runs.sort((x, y) => riegel(x, 10) - riegel(y, 10))[0] ?? null
}

export function previsionCourse(d: Donnees, jour = aujourdhui()): PrevisionCourse | null {
  const best = meilleureSortie(d, jour)
  if (!best) return null
  const avant = meilleureSortie(d, decaler(jour, -30))
  return {
    depuis: best,
    distances: DISTANCES.map((x) => ({ nom: x.nom, km: x.km, minutes: riegel(best, x.km), ilYAUnMois: avant ? riegel(avant, x.km) : null })),
  }
}

/** 1h52'30 / 23'45 */
export const chrono = (minutes: number) => {
  const total = Math.round(minutes * 60), h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60
  return h ? `${h}h${String(m).padStart(2, '0')}'${String(s).padStart(2, '0')}` : `${m}'${String(s).padStart(2, '0')}`
}

/** La prévision la plus excitante (cap le plus proche) parmi tous tes exercices */
export function meilleurePrevision(d: Donnees) {
  const groupes: Record<string, Progression[]> = {}
  for (const p of d.progression) (groupes[p.exercice] ??= []).push(p)
  return Object.entries(groupes)
    .map(([exercice, l]) => ({ exercice, unite: l[0].unite, p: previsionExercice(l.sort((a, b) => a.jour.localeCompare(b.jour))) }))
    .filter((x) => x.p?.dateCap && x.p.fiabilite !== 'faible')
    .sort((a, b) => a.p!.dateCap!.localeCompare(b.p!.dateCap!))[0] ?? null
}

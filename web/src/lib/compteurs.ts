/** Petits compteurs partagés par le niveau, les badges et les trophées (records, séries, temps sous tension…) */
import { aujourdhui, decaler, lundi } from './dates'
import type { Donnees, SerieFaite } from './types'
import { scoreJour } from './vie'

/** Les jours où tu as battu un record (une valeur qui dépasse ton meilleur précédent sur le même exercice) */
export function joursRecords(d: Donnees) {
  const meilleur: Record<string, number> = {}
  const jours: string[] = []
  const vus = new Set<string>()   // un seul record par exercice et par jour (noter 10 s, 11 s, 12 s d'affilée n'en fait qu'un)
  for (const p of [...d.progression].sort((a, b) => a.jour.localeCompare(b.jour))) {
    const cle = `${p.exercice}|${p.jour}`
    if (meilleur[p.exercice] != null && p.valeur > meilleur[p.exercice] && !vus.has(cle)) { jours.push(p.jour); vus.add(cle) }
    meilleur[p.exercice] = Math.max(meilleur[p.exercice] ?? 0, p.valeur)
  }
  return jours
}
export const records = (d: Donnees) => joursRecords(d).length

export const seriesFaites = (d: Donnees) =>
  d.seances.reduce((t, s) => { try { return t + (JSON.parse(s.details) as SerieFaite[]).length } catch { return t } }, 0)

export function plusLongueSerieQcm(d: Donnees) {
  const jours = [...new Set(d.journal.map((j) => j.jour))].sort()
  let best = 0, cur = 0
  jours.forEach((j, i) => { cur = i && decaler(jours[i - 1], 1) === j ? cur + 1 : 1; best = Math.max(best, cur) })
  return best
}

export const seanceFaiteLe = (d: Donnees, jour: string) =>
  d.seances.some((s) => s.jour === jour) || d.activites.some((a) => a.jour === jour && a.type === 'strength_training')

/** Le temps total tenu en isométrie (séries en secondes) */
export function tempsSousTension(d: Donnees) {
  return d.seances.reduce((t, s) => {
    try { return t + (JSON.parse(s.details) as SerieFaite[]).filter((x) => x.unite === 's').reduce((a, x) => a + x.valeur, 0) } catch { return t }
  }, 0)
}

/** Une semaine passée sans aucune mission du jour ratée */
export function semaineSansFaute(d: Donnees) {
  for (let l = lundi('2026-11-30'); l < lundi(aujourdhui()); l = decaler(l, 7)) {
    const v = statsVieEntre(d, l, decaler(l, 7))
    if (v) return true
  }
  return false
}
function statsVieEntre(d: Donnees, debut: string, fin: string) {
  for (let j = debut; j < fin; j = decaler(j, 1)) if (scoreJour(d, j) < 1) return false
  return true
}

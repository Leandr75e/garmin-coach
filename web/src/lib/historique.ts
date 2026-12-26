/** Tes séances faites : celles de l'app (téléphone ou montre) + celles que seul Garmin a reçues, sans doublon */
import type { Activite, Donnees, SeanceFaite, SerieFaite } from './types'

export interface SeanceHistorique {
  id: string; jour: string; debut: Date; nom: string; duree_min: number | null
  series: number | null; rpe: number | null; fc_moy: number | null; note: string | null
}

const MARGE = 30 * 60000   // la montre et l'app ne démarrent pas forcément à la même minute
const debutGarmin = (a: Activite) => new Date(a.debut.replace(' ', 'T'))   // Garmin donne l'heure locale
const fin = (debut: Date, min: number | null) => debut.getTime() + (min ?? 0) * 60000

const memeSeance = (s: SeanceFaite, a: Activite) => {
  const ds = new Date(s.debut), da = debutGarmin(a)
  return ds.getTime() <= fin(da, a.duree_min) + MARGE && da.getTime() <= fin(ds, s.duree_min) + MARGE
}
const nbSeries = (s: SeanceFaite) => { try { return (JSON.parse(s.details) as SerieFaite[]).length } catch { return 0 } }

/** Le nom donné par l'appli Garmin Coach (« OAH 2 »), sinon « Calisthénie » (Garmin dit « Musculation ») */
export const nomSeanceGarmin = (a: Activite) => (a.nom && !/^(musculation|strength( training)?|force)$/i.test(a.nom.trim()) ? a.nom : 'Calisthénie')

export function historiqueSeances(d: Donnees): SeanceHistorique[] {
  const garmin = d.activites.filter((a) => a.type === 'strength_training')
  const app = d.seances.map((s): SeanceHistorique => ({
    id: s.id, jour: s.jour, debut: new Date(s.debut), nom: s.nom, duree_min: s.duree_min, series: nbSeries(s), rpe: s.rpe,
    fc_moy: garmin.find((a) => memeSeance(s, a))?.fc_moy ?? null, note: s.note,
  }))
  const seulGarmin = garmin.filter((a) => !d.seances.some((s) => memeSeance(s, a))).map((a): SeanceHistorique => ({
    id: `garmin-${a.id}`, jour: a.jour, debut: debutGarmin(a), nom: nomSeanceGarmin(a), duree_min: a.duree_min, series: null, rpe: null,
    fc_moy: a.fc_moy, note: null,
  }))
  return [...app, ...seulGarmin].sort((x, y) => y.debut.getTime() - x.debut.getTime())
}

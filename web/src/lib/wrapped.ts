/**
 * Le « Wrapped » de la semaine (lundi → dimanche) : ta semaine résumée en quelques écrans.
 * Calcul pur (aucune dépendance au téléphone) : utilisé par l'app ET par le robot des notifications.
 */
import { aujourdhui, decaler, lundi } from './dates'
import { meilleurePrevision } from './previsions'
import { SEUIL_VERT } from './recup'
import { besoinSommeil } from './sommeil'
import type { Donnees } from './types'
import { historiqueJours, missionsDeLaSemaine, compteHebdo } from './vie'

const moy = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null)
const minutesCoucher = (h: string) => { const m = +h.slice(11, 13) * 60 + +h.slice(14, 16); return m < 12 * 60 ? m + 1440 : m }
const COURSE = ['running', 'treadmill_running', 'trail_running', 'track_running']

/** Quelle semaine montrer : le dimanche, la semaine qui se termine ; sinon la dernière semaine complète */
export const semaineDuWrapped = (jour = aujourdhui()) => (new Date(jour + 'T12:00').getDay() === 0 ? lundi(jour) : lundi(decaler(jour, -7)))
/** Le Wrapped s'ouvre tout seul le dimanche à partir de 18h, et le lundi si tu l'as raté */
export const wrappedDisponible = (maintenant = new Date()) => (maintenant.getDay() === 0 && maintenant.getHours() >= 18) || maintenant.getDay() === 1

function semaine(d: Donnees, l: string) {
  const fin = decaler(l, 7)
  const dans = <T extends { jour: string }>(x: T[]) => x.filter((y) => y.jour >= l && y.jour < fin)
  const recup = dans(d.recup), nuits = dans(d.sommeil).filter((n) => n.duree_totale_min)
  const acts = dans(d.activites)
  const joursSeance = new Set([...dans(d.seances).map((s) => s.jour), ...acts.filter((a) => a.type === 'strength_training').map((a) => a.jour)])
  const courses = acts.filter((a) => COURSE.includes(a.type))
  return {
    recupMoy: moy(recup.map((r) => r.score)), nuitMoy: moy(nuits.map((n) => n.duree_totale_min!)),
    seances: joursSeance.size, km: courses.reduce((t, a) => t + (a.distance_km ?? 0), 0),
    effort: dans(d.effort).reduce((t, e) => t + (e.points_total ?? 0), 0), recup, nuits, courses,
  }
}

export interface Wrapped {
  lundi: string; dimanche: string; enCours: boolean
  recup: { moy: number | null; avant: number | null; meilleur: { jour: string; score: number } | null; verts: number; jours: number }
  sommeil: { moy: number | null; avant: number | null; plusLongue: { jour: string; min: number } | null; dette: number; coucher: string | null; besoin: number }
  sport: { seances: number; seancesAvant: number; courses: number; km: number; kmAvant: number; effort: number; effortAvant: number; activites: number }
  records: { exercice: string; valeur: number; unite: string; avant: number }[]
  missions: { score: number | null; parfaites: number; xp: number; hebdosOk: number; hebdos: number }
  prevision: { exercice: string; cap: number; unite: string; date: string } | null
  titre: { emoji: string; nom: string; phrase: string }
}

export function wrapped(d: Donnees, l = semaineDuWrapped()): Wrapped {
  const fin = decaler(l, 7), s = semaine(d, l), p = semaine(d, decaler(l, -7))
  const meilleur = [...s.recup].sort((a, b) => b.score - a.score)[0]
  const longue = [...s.nuits].sort((a, b) => b.duree_totale_min! - a.duree_totale_min!)[0]
  const besoin = besoinSommeil(d, l).minutes
  const couchers = s.nuits.map((n) => n.coucher).filter((x): x is string => !!x).map(minutesCoucher)
  const cm = moy(couchers)

  // Records battus dans la semaine (meilleur de la semaine > meilleur d'avant)
  const records: Wrapped['records'] = []
  for (const ex of new Set(d.progression.filter((x) => x.jour >= l && x.jour < fin).map((x) => x.exercice))) {
    const l2 = d.progression.filter((x) => x.exercice === ex)
    const avant = Math.max(0, ...l2.filter((x) => x.jour < l).map((x) => x.valeur))
    const cette = Math.max(...l2.filter((x) => x.jour >= l && x.jour < fin).map((x) => x.valeur))
    if (avant > 0 && cette > avant) records.push({ exercice: ex, valeur: cette, unite: l2[0].unite, avant })
  }
  records.sort((a, b) => b.valeur / b.avant - a.valeur / a.avant)

  const jours = historiqueJours(d).filter((x) => x.jour >= l && x.jour < fin)
  const hebdos = missionsDeLaSemaine(l)
  const prev = meilleurePrevision(d)

  const w: Omit<Wrapped, 'titre'> = {
    lundi: l, dimanche: decaler(l, 6), enCours: aujourdhui() < decaler(l, 6),
    recup: { moy: s.recupMoy, avant: p.recupMoy, meilleur: meilleur ? { jour: meilleur.jour, score: meilleur.score } : null, verts: s.recup.filter((r) => r.couleur === '🟢').length, jours: s.recup.length },
    sommeil: { moy: s.nuitMoy, avant: p.nuitMoy, plusLongue: longue ? { jour: longue.jour, min: longue.duree_totale_min! } : null,
      dette: s.nuits.reduce((t, n) => t + Math.max(0, besoin - n.duree_totale_min!), 0),
      coucher: cm != null ? `${Math.floor((cm / 60) % 24)}h${String(Math.round(cm % 60)).padStart(2, '0')}` : null, besoin },
    sport: { seances: s.seances, seancesAvant: p.seances, courses: s.courses.length, km: s.km, kmAvant: p.km, effort: s.effort, effortAvant: p.effort,
      activites: d.activites.filter((a) => a.jour >= l && a.jour < fin && a.type !== 'meditation').length },
    records,
    missions: { score: moy(jours.map((x) => x.score)), parfaites: jours.filter((x) => x.score === 1).length,
      xp: jours.reduce((t, x) => t + x.gain - x.perte, 0), hebdosOk: hebdos.filter((m) => compteHebdo(d, m, l) >= m.cible).length, hebdos: hebdos.length },
    prevision: prev ? { exercice: prev.exercice, cap: prev.p!.cap, unite: prev.unite, date: prev.p!.dateCap! } : null,
  }
  return { ...w, titre: titreDeLaSemaine(w) }
}

/** Le titre de ta semaine : ce qui t'a le plus distingué */
function titreDeLaSemaine(w: Omit<Wrapped, 'titre'>): Wrapped['titre'] {
  const candidats: [number, Wrapped['titre']][] = [
    [w.records.length * 3, { emoji: '🏆', nom: 'Chasseur de records', phrase: `${w.records.length} record${w.records.length > 1 ? 's' : ''} tombé${w.records.length > 1 ? 's' : ''} cette semaine. Tu ne t'arrêtes plus.` }],
    [w.sport.seances >= 4 ? w.sport.seances + 1 : 0, { emoji: '🦾', nom: 'La Machine', phrase: `${w.sport.seances} séances en une semaine. Le sol commence à avoir peur de toi.` }],
    [w.sport.km >= 20 ? w.sport.km / 5 : 0, { emoji: '🏃', nom: 'Avaleur de bitume', phrase: `${Math.round(w.sport.km)} km au compteur. Tes chaussures demandent une pause.` }],
    [(w.recup.moy ?? 0) >= SEUIL_VERT ? 5 : 0, { emoji: '💚', nom: 'Batterie pleine', phrase: 'Ta récup est restée dans le vert. Tu as géré ton corps comme un pro.' }],
    [(w.sommeil.moy ?? 0) >= w.sommeil.besoin ? 4.5 : 0, { emoji: '👑', nom: 'Roi du sommeil', phrase: 'Tu as dormi ce dont tu avais besoin. C\'est rare, savoure.' }],
    [w.missions.parfaites >= 4 ? w.missions.parfaites : 0, { emoji: '✅', nom: 'Discipline de fer', phrase: `${w.missions.parfaites} journées parfaites. Rien ne t'a échappé.` }],
    [(w.recup.moy ?? 100) < 55 ? 3 : 0, { emoji: '🔋', nom: 'Semaine de recharge', phrase: 'Ton corps a beaucoup encaissé. La semaine prochaine, on reconstruit.' }],
  ]
  const top = candidats.sort((a, b) => b[0] - a[0])[0]
  return top[0] > 0 ? top[1] : { emoji: '🧱', nom: 'Semaine de construction', phrase: 'Pas spectaculaire, mais chaque brique compte. La régularité finit toujours par payer.' }
}

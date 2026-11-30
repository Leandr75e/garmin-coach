/** Niveaux, XP, badges et quêtes : tout est calculé à partir de tes vraies données */
import { aujourdhui, decaler, lundi } from './dates'
import { etatObjectif, OBJECTIFS } from './objectifs'
import { PLANNING } from './programme'
import type { Donnees, SerieFaite } from './types'
import { scoreJour, statsVie } from './vie'

export const XP = { seance: 50, seanceMontre: 30, qcm: 10, km: 2, record: 100, palier: 250 }

const TITRES = [
  [1, 'Débutant motivé'], [3, 'Apprenti du levier'], [5, 'Athlète du sol'], [8, 'Maître de l\'équilibre'],
  [12, 'Bête de gainage'], [16, 'Défieur de gravité'], [20, 'Légende calisthénique'],
] as const

/** Nombre de records battus (une valeur qui dépasse ton meilleur précédent sur le même exercice) */
function records(d: Donnees) {
  const meilleur: Record<string, number> = {}
  let n = 0
  for (const p of [...d.progression].sort((a, b) => a.jour.localeCompare(b.jour))) {
    if (meilleur[p.exercice] != null && p.valeur > meilleur[p.exercice]) n++
    meilleur[p.exercice] = Math.max(meilleur[p.exercice] ?? 0, p.valeur)
  }
  return n
}

const seriesFaites = (d: Donnees) =>
  d.seances.reduce((t, s) => { try { return t + (JSON.parse(s.details) as SerieFaite[]).length } catch { return t } }, 0)

export function plusLongueSerieQcm(d: Donnees) {
  const jours = [...new Set(d.journal.map((j) => j.jour))].sort()
  let best = 0, cur = 0
  jours.forEach((j, i) => { cur = i && decaler(jours[i - 1], 1) === j ? cur + 1 : 1; best = Math.max(best, cur) })
  return best
}

const seanceFaiteLe = (d: Donnees, jour: string) =>
  d.seances.some((s) => s.jour === jour) || d.activites.some((a) => a.jour === jour && a.type === 'strength_training')

export function profil(d: Donnees) {
  const joursSeances = new Set(d.seances.map((s) => s.jour))
  const seancesMontre = d.activites.filter((a) => a.type === 'strength_training' && !joursSeances.has(a.jour)).length
  const km = d.activites.filter((a) => a.type === 'running').reduce((t, a) => t + (a.distance_km ?? 0), 0)
  const nbRecords = records(d)
  const paliers = OBJECTIFS.reduce((t, o) => t + etatObjectif(d, o).atteints, 0)
  const vie = statsVie(d)
  const xpTrophees = trophees(d).reduce((s, tr) => s + XP_TROPHEE.slice(0, niveauTrophee(tr)).reduce((a, b) => a + b, 0), 0)
  const xpSport = Math.round(d.seances.length * XP.seance + seancesMontre * XP.seanceMontre + d.journal.length * XP.qcm
    + km * XP.km + nbRecords * XP.record + paliers * XP.palier)
  const xp = xpSport + vie.xp + xpTrophees
  // Niveau n atteint à 60 × (n-1)² XP : chaque niveau demande un peu plus que le précédent
  const niveau = Math.floor(Math.sqrt(xp / 60)) + 1
  const debutNiveau = 60 * (niveau - 1) ** 2, finNiveau = 60 * niveau ** 2
  const titre = [...TITRES].reverse().find(([n]) => niveau >= n)![1]
  return { xp, niveau, titre, part: (xp - debutNiveau) / (finNiveau - debutNiveau), reste: finNiveau - xp,
    seances: d.seances.length + seancesMontre, km, records: nbRecords, paliers, xpSport, xpVie: vie.xp, xpTrophees }
}

export interface Badge { id: string; emoji: string; nom: string; desc: string; ok: boolean; avance?: string; domaine?: 'sport' | 'vie' }

export function badges(d: Donnees): Badge[] {
  const runMax = Math.max(0, ...d.activites.filter((a) => a.type === 'running').map((a) => a.distance_km ?? 0))
  const best = (nom: string) => Math.max(0, ...d.progression.filter((p) => p.exercice === nom).map((p) => p.valeur))
  const candle = Math.min(best('OAH candlestick bras gauche'), best('OAH candlestick bras droit'))
  const serieQcm = plusLongueSerieQcm(d)
  const series = seriesFaites(d)
  // Semaine parfaite : toutes les séances du plan A faites du lundi au dimanche
  const semaines = [...new Set([...d.seances.map((s) => s.jour), ...d.activites.map((a) => a.jour)].map(lundi))]
  const parfaite = semaines.filter((l) => l < lundi(aujourdhui())).some((l) => [0, 1, 2, 3, 4, 5, 6].every((i) => {
    const j = decaler(l, i)
    return !PLANNING.A[new Date(j + 'T12:00').getDay()] || seanceFaiteLe(d, j)
  }))
  const nuits = [...d.sommeil].sort((a, b) => a.jour.localeCompare(b.jour))
  let nuitsOk = 0, nuitsMax = 0
  nuits.forEach((n) => { nuitsOk = (n.duree_totale_min ?? 0) >= 450 ? nuitsOk + 1 : 0; nuitsMax = Math.max(nuitsMax, nuitsOk) })
  const recupMax = Math.max(0, ...d.recup.map((r) => r.score))
  const entrainements = [
    ...d.seances.map((s) => ({ jour: s.jour, heure: new Date(s.debut).toTimeString().slice(0, 2) })),
    ...d.activites.filter((a) => a.type !== 'meditation').map((a) => ({ jour: a.jour, heure: a.debut.slice(11, 13) })),
  ].sort((a, b) => a.jour.localeCompare(b.jour))
  const jours = [...new Set(entrainements.map((x) => x.jour))]
  const retour = jours.some((j, i) => i > 0 && (new Date(j).getTime() - new Date(jours[i - 1]).getTime()) / 86400000 >= 6)
  const parJour: Record<string, number> = {}
  d.activites.filter((a) => a.type !== 'meditation').forEach((a) => (parJour[a.jour] = (parJour[a.jour] ?? 0) + 1))
  const double = Object.values(parJour).some((n) => n >= 2)
  const tension = tempsSousTension(d)
  const vie = statsVie(d)
  const equilibre = [...new Set(d.journal.map((q) => q.jour))].filter((j) => j >= '2026-11-30').some((j) => scoreJour(d, j) === 1 && seanceFaiteLe(d, j))

  return [
    { id: 'premiere', emoji: '🥇', nom: 'Première séance', desc: 'Terminer une séance avec le mode séance', ok: d.seances.length >= 1 },
    { id: 'qcm7', emoji: '🔥', nom: 'Série de 7', desc: 'QCM rempli 7 jours d\'affilée', ok: serieQcm >= 7, avance: `${Math.min(serieQcm, 7)}/7` },
    { id: 'parfaite', emoji: '📅', nom: 'Semaine parfaite', desc: 'Toutes les séances du plan faites dans la semaine', ok: parfaite },
    { id: 'series100', emoji: '💯', nom: '100 séries', desc: '100 séries validées en mode séance', ok: series >= 100, avance: `${Math.min(series, 100)}/100` },
    { id: 'straddle10', emoji: '🤸', nom: 'Straddle 10 s', desc: '10 secondes de straddle planche', ok: best('Straddle planche') >= 10, avance: `${best('Straddle planche')}/10 s` },
    { id: 'full', emoji: '🦅', nom: 'Envol', desc: 'Première full planche tenue', ok: best('Full planche') >= 1 },
    { id: 'candle5', emoji: '🕯️', nom: 'Bougie stable', desc: 'Candlestick 5 s sur chaque bras', ok: candle >= 5, avance: `${candle}/5 s` },
    { id: 'semi', emoji: '🏃', nom: 'Semi', desc: 'Courir 21,1 km', ok: runMax >= 21.1, avance: `${runMax.toFixed(1).replace('.', ',')}/21,1 km` },
    { id: 'km30', emoji: '🛣️', nom: 'Mur des 30', desc: 'Courir 30 km', ok: runMax >= 30, avance: `${runMax.toFixed(0)}/30 km` },
    { id: 'marathon', emoji: '🏅', nom: 'Marathonien', desc: 'Courir 42,2 km', ok: runMax >= 42.2 },
    { id: 'dormeur', emoji: '🌙', nom: 'Dormeur pro', desc: '7 nuits d\'affilée de 7h30 ou plus', ok: nuitsMax >= 7, avance: `${Math.min(nuitsMax, 7)}/7` },
    { id: 'recup90', emoji: '💚', nom: 'Batterie pleine', desc: 'Une récupération de 90 % ou plus', ok: recupMax >= 90, avance: `max ${recupMax} %` },
    { id: 'records10', emoji: '🏆', nom: 'Chasseur de records', desc: '10 records battus', ok: records(d) >= 10, avance: `${Math.min(records(d), 10)}/10` },
    { id: 'leve-tot', emoji: '🌅', nom: 'Lève-tôt', desc: 'Une séance commencée avant 9h', ok: entrainements.some((x) => x.heure < '09') },
    { id: 'minuit', emoji: '🌃', nom: 'Coureur de minuit', desc: 'Une course entre minuit et 5h', ok: d.activites.some((a) => a.type === 'running' && a.debut.slice(11, 13) < '05') },
    { id: 'retour', emoji: '🔄', nom: 'Retour en force', desc: 'Reprendre après 5 jours ou plus sans entraînement', ok: retour },
    { id: 'double', emoji: '⚡', nom: 'Double effort', desc: 'Deux activités le même jour', ok: double },
    { id: 'zen', emoji: '🧘', nom: 'Zen', desc: 'Faire une séance de récup active', ok: d.seances.some((s) => s.cle === 'recup') },
    { id: 'planb', emoji: '🅱️', nom: 'Plan B assumé', desc: 'Faire la séance du dimanche en plan B', ok: d.seances.some((s) => s.plan === 'B') },
    { id: 'tension', emoji: '⏱️', nom: '10 min sous tension', desc: '10 minutes cumulées en maintien (mode séance)', ok: tension >= 600, avance: `${Math.round(tension / 60)}/10 min` },
    // --- Vie
    { id: 'premiere-mission', domaine: 'vie', emoji: '🌱', nom: 'Premier pas', desc: 'Accomplir ta première mission', ok: vie.faites > 0 },
    { id: 'journee-parfaite', domaine: 'vie', emoji: '✨', nom: 'Journée parfaite', desc: 'Toutes les missions du jour accomplies', ok: vie.parfaites > 0 },
    { id: 'serie3', domaine: 'vie', emoji: '🔥', nom: 'En feu', desc: '3 journées parfaites d’affilée', ok: vie.meilleure >= 3, avance: `${Math.min(vie.meilleure, 3)}/3` },
    { id: 'serie7', domaine: 'vie', emoji: '☄️', nom: 'Inarrêtable', desc: '7 journées parfaites d’affilée', ok: vie.meilleure >= 7, avance: `${Math.min(vie.meilleure, 7)}/7` },
    { id: 'serie30', domaine: 'vie', emoji: '👑', nom: 'Moine Shaolin', desc: '30 journées parfaites d’affilée', ok: vie.meilleure >= 30, avance: `${Math.min(vie.meilleure, 30)}/30` },
    { id: 'hebdo', domaine: 'vie', emoji: '📆', nom: 'Mission accomplie', desc: 'Réussir une mission de la semaine', ok: vie.hebdos > 0 },
    { id: 'semaine', domaine: 'vie', emoji: '🗓️', nom: 'Semaine parfaite', desc: 'Toutes les missions de la semaine réussies', ok: vie.semainesParfaites > 0 },
    { id: 'etape', domaine: 'vie', emoji: '🪜', nom: 'En route', desc: 'Valider une étape du défi du mois ou de la quête', ok: vie.etapes > 0 },
    { id: 'mois', domaine: 'vie', emoji: '🏅', nom: 'Défi relevé', desc: 'Terminer un défi du mois', ok: vie.projets > 0 },
    { id: 'equilibre', domaine: 'vie', emoji: '⚖️', nom: 'Équilibre', desc: 'Le même jour : séance du plan, QCM et toutes tes missions', ok: equilibre },
    { id: 'zero-rate', domaine: 'vie', emoji: '🛡️', nom: 'Sans faute', desc: 'Une semaine entière sans aucune mission ratée', ok: semaineSansFaute(d) },
    { id: 'centurion', domaine: 'vie', emoji: '💯', nom: 'Centurion', desc: '100 missions accomplies', ok: vie.faites >= 100, avance: `${Math.min(vie.faites, 100)}/100` },
  ]
}

export interface Quete { emoji: string; nom: string; fait: number; but: number; xp: number }

/** Les défis de la semaine en cours (lundi → dimanche) */
export function quetes(d: Donnees): Quete[] {
  const l = lundi(aujourdhui()), jours = Array.from({ length: 7 }, (_, i) => decaler(l, i))
  const prevues = jours.filter((j) => PLANNING.A[new Date(j + 'T12:00').getDay()]).length
  return [
    { emoji: '💪', nom: 'Faire toutes les séances prévues', fait: jours.filter((j) => PLANNING.A[new Date(j + 'T12:00').getDay()] && seanceFaiteLe(d, j)).length, but: prevues, xp: 150 },
    { emoji: '📝', nom: 'Remplir le QCM chaque jour', fait: d.journal.filter((q) => jours.includes(q.jour)).length, but: 7, xp: 70 },
    { emoji: '🌙', nom: 'Dormir 7h30 ou plus, 5 nuits', fait: d.sommeil.filter((s) => jours.includes(s.jour) && (s.duree_totale_min ?? 0) >= 450).length, but: 5, xp: 100 },
    { emoji: '📒', nom: 'Noter 3 résultats dans le carnet', fait: d.progression.filter((p) => jours.includes(p.jour)).length, but: 3, xp: 60 },
  ]
}

// --- Trophées à paliers : bronze, argent, or, platine
export const NIVEAUX_TROPHEE = [
  { nom: 'Bronze', couleur: '#cd7f32' }, { nom: 'Argent', couleur: '#c0c7d1' },
  { nom: 'Or', couleur: '#f5c518' }, { nom: 'Platine', couleur: '#7fe7ff' },
]
const XP_TROPHEE = [50, 100, 200, 400]
export interface Trophee { id: string; emoji: string; nom: string; desc: string; unite: string; valeur: number; seuils: [number, number, number, number]; domaine: 'sport' | 'vie' }
export const niveauTrophee = (tr: Trophee) => tr.seuils.filter((s) => tr.valeur >= s).length

function tempsSousTension(d: Donnees) {
  return d.seances.reduce((t, s) => {
    try { return t + (JSON.parse(s.details) as SerieFaite[]).filter((x) => x.unite === 's').reduce((a, x) => a + x.valeur, 0) } catch { return t }
  }, 0)
}

export function trophees(d: Donnees): Trophee[] {
  const best = (...noms: string[]) => Math.max(0, ...d.progression.filter((p) => noms.includes(p.exercice)).map((p) => p.valeur))
  const candle = Math.min(best('OAH candlestick bras gauche'), best('OAH candlestick bras droit'))
  const runs = d.activites.filter((a) => a.type === 'running')
  const joursSeances = new Set(d.seances.map((s) => s.jour))
  const nbSeances = d.seances.length + d.activites.filter((a) => a.type === 'strength_training' && !joursSeances.has(a.jour)).length
  const semaines = [...new Set([...d.seances.map((s) => s.jour), ...d.activites.map((a) => a.jour)].map(lundi))].filter((l) => l < lundi(aujourdhui()))
  const parfaites = semaines.filter((l) => [0, 1, 2, 3, 4, 5, 6].every((i) => {
    const j = decaler(l, i)
    return !PLANNING.A[new Date(j + 'T12:00').getDay()] || seanceFaiteLe(d, j)
  })).length
  const vie = statsVie(d)
  const T = (id: string, emoji: string, nom: string, desc: string, unite: string, valeur: number, seuils: [number, number, number, number], domaine: 'sport' | 'vie' = 'sport'): Trophee =>
    ({ id, emoji, nom, desc, unite, valeur, seuils, domaine })
  return [
    T('assidu', '💪', 'Assidu', 'Séances de calisthénie', 'séances', nbSeances, [10, 50, 150, 300]),
    T('bitume', '🏃', 'Bitume', 'Kilomètres courus au total', 'km', Math.round(runs.reduce((t, a) => t + (a.distance_km ?? 0), 0)), [50, 200, 500, 1000]),
    T('longue', '🛣️', 'Sortie longue', 'Ta plus longue course', 'km', Math.round(Math.max(0, ...runs.map((a) => a.distance_km ?? 0)) * 10) / 10, [10, 21.1, 30, 42.2]),
    T('straddle', '🤸', 'Straddle', 'Straddle planche tenue', 's', best('Straddle planche'), [5, 10, 15, 20]),
    T('full', '🦅', 'Full planche', 'Full planche tenue', 's', best('Full planche'), [1, 3, 5, 10]),
    T('candle', '🕯️', 'Candlestick', 'OAH candlestick (bras le plus faible)', 's', candle, [3, 5, 10, 15]),
    T('hspu', '🙃', 'HSPU', 'HSPU d\'affilée', 'reps', best("HSPU d'affilée"), [10, 13, 16, 20]),
    T('tension', '⏱️', 'Sous tension', 'Temps cumulé en maintien (mode séance)', 'min', Math.round(tempsSousTension(d) / 60), [5, 30, 90, 250]),
    T('records', '🏆', 'Chasseur', 'Records battus', 'records', records(d), [5, 15, 40, 100]),
    T('qcm', '🔥', 'Régulier', 'Plus longue série de QCM', 'jours', plusLongueSerieQcm(d), [7, 30, 90, 365]),
    T('semaines', '📅', 'Plan suivi', 'Semaines parfaites', 'semaines', parfaites, [1, 4, 12, 26]),
    T('nuits', '🌙', 'Dormeur', 'Nuits de 7h30 ou plus', 'nuits', d.sommeil.filter((s) => (s.duree_totale_min ?? 0) >= 450).length, [10, 50, 150, 300]),
    T('vert', '💚', 'Jours verts', 'Récupérations dans le vert', 'jours', d.recup.filter((r) => r.score >= 67).length, [5, 25, 75, 200]),
    T('coches', '✅', 'Discipline', 'Missions du jour accomplies', 'missions', vie.faites, [25, 150, 600, 1500], 'vie'),
    T('chaine', '🔗', 'Chaîne', 'Plus longue série de journées parfaites', 'jours', vie.meilleure, [3, 14, 45, 120], 'vie'),
    T('parfaites', '✨', 'Journées parfaites', 'Journées avec toutes les missions faites', 'jours', vie.parfaites, [1, 10, 50, 150], 'vie'),
    T('hebdos', '📆', 'Missions', 'Missions de la semaine réussies', 'missions', vie.hebdos, [3, 20, 60, 150], 'vie'),
    T('etapes', '🪜', 'Grimpeur', 'Étapes de défis et quêtes validées', 'étapes', vie.etapes, [4, 15, 40, 100], 'vie'),
    T('projets', '🚀', 'Visionnaire', 'Défis du mois et quêtes terminés', 'défis', vie.projets, [1, 4, 10, 20], 'vie'),
  ]
}

/** Une semaine passée sans aucune mission du jour ratée */
function semaineSansFaute(d: Donnees) {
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

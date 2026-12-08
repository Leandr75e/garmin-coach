/** Niveaux, XP, badges et quêtes : tout est calculé à partir de tes vraies données */
import { aujourdhui, decaler, lundi } from './dates'
import { etatObjectif, OBJECTIFS } from './objectifs'
import { PLANNING } from './programme'
import type { Donnees, SerieFaite } from './types'
import { compteHebdo, DEBUT, DEBUT_4_MISSIONS, EQUILIBRAGE, clePeriodeMois, clePeriodeSaison, defiDuMois, etapesFaites, faite, finMois, missionsDeLaSemaine, missionsDuJour, queteDeSaison, scoreJour, statsVie } from './vie'
import { comparaisons } from './monde'

export const XP = { seance: 50, seanceMontre: 30, qcm: 10, km: 2, record: 100, palier: 250 }

const TITRES = [
  [1, 'Débutant motivé'], [3, 'Apprenti du levier'], [5, 'Athlète du sol'], [8, 'Maître de l\'équilibre'],
  [12, 'Bête de gainage'], [16, 'Défieur de gravité'], [20, 'Légende calisthénique'],
] as const

/** Les jours où tu as battu un record (une valeur qui dépasse ton meilleur précédent sur le même exercice) */
function joursRecords(d: Donnees) {
  const meilleur: Record<string, number> = {}
  const jours: string[] = []
  const vus = new Set<string>()   // depuis l'équilibrage : un seul record par exercice et par jour (noter 10 s, 11 s, 12 s d'affilée n'en fait qu'un)
  for (const p of [...d.progression].sort((a, b) => a.jour.localeCompare(b.jour))) {
    const cle = `${p.exercice}|${p.jour}`
    if (meilleur[p.exercice] != null && p.valeur > meilleur[p.exercice] && !(p.jour >= EQUILIBRAGE && vus.has(cle))) { jours.push(p.jour); vus.add(cle) }
    meilleur[p.exercice] = Math.max(meilleur[p.exercice] ?? 0, p.valeur)
  }
  return jours
}
const records = (d: Donnees) => joursRecords(d).length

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
  const paliers = OBJECTIFS.reduce((t, o) => t + etatObjectif(d, o).gagnes, 0)
  const vie = statsVie(d)
  const xpTrophees = trophees(d).reduce((s, tr) => s + XP_TROPHEE.slice(0, niveauTrophee(tr)).reduce((a, b) => a + b, 0), 0)
  const listeBadges = badges(d)
  const xpBadges = listeBadges.filter((b) => b.ok).reduce((t, b) => t + RARETES[b.rarete].xp, 0)
  const xpCollections = collections(listeBadges).filter((c) => c.complete).reduce((t, c) => t + c.xp, 0)
  const xpSport = Math.round(d.seances.length * XP.seance + seancesMontre * XP.seanceMontre + d.journal.length * XP.qcm
    + km * XP.km + nbRecords * XP.record + paliers * XP.palier)
  const xp = xpSport + vie.xp + xpTrophees + xpBadges + xpCollections
  // Niveau n atteint à 60 × (n-1)² XP : chaque niveau demande un peu plus que le précédent
  const niveau = Math.floor(Math.sqrt(xp / 60)) + 1
  const debutNiveau = 60 * (niveau - 1) ** 2, finNiveau = 60 * niveau ** 2
  const titre = [...TITRES].reverse().find(([n]) => niveau >= n)![1]
  return { xp, niveau, titre, part: (xp - debutNiveau) / (finNiveau - debutNiveau), reste: finNiveau - xp,
    seances: d.seances.length + seancesMontre, km, records: nbRecords, paliers, xpSport, xpVie: vie.xp, xpTrophees, xpBadges, xpCollections,
    badgesObtenus: listeBadges.filter((b) => b.ok).length, badgesTotal: listeBadges.length }
}

// --- Rareté des badges, du plus simple au plus fou : Fer, Commun, Rare, Épique, Légendaire, Mythique
export type Rarete = 'fer' | 'commun' | 'rare' | 'epique' | 'legendaire' | 'mythique'
export const ORDRE_RARETES: Rarete[] = ['fer', 'commun', 'rare', 'epique', 'legendaire', 'mythique']
export const RARETES: Record<Rarete, { nom: string; couleur: string; xp: number }> = {
  fer: { nom: 'Fer', couleur: '#9c8578', xp: 10 },
  commun: { nom: 'Commun', couleur: '#aeb4bd', xp: 25 },
  rare: { nom: 'Rare', couleur: '#5aa9f0', xp: 60 },
  epique: { nom: 'Épique', couleur: '#9888f0', xp: 150 },
  legendaire: { nom: 'Légendaire', couleur: '#e6c178', xp: 350 },
  mythique: { nom: 'Mythique', couleur: '#ff4d6d', xp: 800 },
}
const PAR_RARETE: Record<Exclude<Rarete, 'commun'>, string[]> = {
  fer: ['premiere', 'qcm1', 'record1', 'k5', 'nuit1', 'vert1', 'seance-montre', 'zen', 'premiere-mission', 'hebdo', 'etape', 'leve-tot',
    'planb', 'double', 'straddle4', 'candle4', 'hspu14'],
  rare: ['parfaite', 'series100', 'candle5', 'semi', 'dormeur', 'recup90', 'records10', 'minuit', 'coeur-athlete',
    'monde-top10', 'mois', 'centurion', 'pas20k', 'abysses', 'lecteur', 'apprenant', 'ie', 'froid',
    'detox', 'carburant', 'anglais', 'symetrie', 'halflay1', 'notes5'],
  epique: ['straddle10', 'km30', 'allure5', 'records3', 'journee6', 'serie7', 'equilibre', 'zero-rate', 'monde-vo2', 'monde-semi', 'km100',
    'horloge', 'phenix', 'arc-en-ciel', 'veille', 'gestion'],
  legendaire: ['sobre30', 'couverture', 'orateur', 'polyglotte', 'entrepreneur'],
  mythique: ['full', 'marathon', 'serie30', 'vo2-60', 'monde-triple'],
}
// Tout ce qui n'est pas listé au-dessus est « Commun »
const RARETE: Record<string, Rarete> = Object.fromEntries(Object.entries(PAR_RARETE).flatMap(([r, ids]) => ids.map((id) => [id, r as Rarete])))
// Badges secrets : on ne sait pas comment les obtenir avant de tomber dessus
const SECRETS: Record<string, string> = {
  'leve-tot': 'Le monde appartient à ceux qui…', minuit: 'Quand tout le monde dort', retour: 'Après une longue absence',
  double: 'Une fois ne suffit pas', planb: 'Il y a toujours une alternative', records3: 'Quand tout s\'enchaîne',
  phenix: 'Renaître de ses cendres', abysses: 'Tout au fond de la nuit',
}

/** Badge d'édition limitée : à décrocher pendant son mois, sinon il est perdu pour toujours */
export interface Limite { periode: string; mois: string; objectif: string; fin: string; restant: number; expire: boolean; enCours: boolean; valeur: number; cible: number; unite: string }
export interface Badge {
  id: string; emoji: string; nom: string; desc: string; ok: boolean; avance?: string; domaine?: 'sport' | 'vie'
  rarete: Rarete; secret?: string; progres?: number   // progres : 0 à 1 quand on peut le mesurer
  collection?: string; limite?: Limite
}
/** "3/7", "12/10 s" -> 3/7, 1.2… (null si pas de fraction) */
function progresDe(avance?: string) {
  const m = avance?.match(/([\d.,]+)\s*\/\s*([\d.,]+)/)
  if (!m) return undefined
  const a = parseFloat(m[1].replace(',', '.')), b = parseFloat(m[2].replace(',', '.'))
  return b ? Math.min(1, a / b) : undefined
}

export function badges(d: Donnees): Badge[] {
  type Brut = Omit<Badge, 'rarete'>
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
  // Carnet : 5 exercices notés le même jour
  const parJourCarnet: Record<string, number> = {}
  d.progression.filter((p) => p.note !== 'point de départ' && p.note !== 'recalage').forEach((p) => (parJourCarnet[p.jour] = (parJourCarnet[p.jour] ?? 0) + 1))
  const notesMax = Math.max(0, ...Object.values(parJourCarnet))
  // +20 % sur un exercice en 30 jours (meilleur des 30 derniers jours vs meilleur d'avant)
  const il30 = decaler(aujourdhui(), -30)
  const progres20 = [...new Set(d.progression.map((p) => p.exercice))].some((ex) => {
    const l = d.progression.filter((p) => p.exercice === ex)
    const avant = Math.max(0, ...l.filter((p) => p.jour < il30).map((p) => p.valeur))
    const recent = Math.max(0, ...l.filter((p) => p.jour >= il30).map((p) => p.valeur))
    return avant > 0 && recent >= avant * 1.2
  })
  // Records 3 jours d'entraînement d'affilée
  const meilleurs: Record<string, number> = {}
  let serieRec = 0, serieRecMax = 0
  for (const j of [...new Set(d.progression.map((p) => p.jour))].sort()) {
    const lignes = d.progression.filter((p) => p.jour === j)
    const record = lignes.some((p) => meilleurs[p.exercice] != null && p.valeur > meilleurs[p.exercice])
    lignes.forEach((p) => (meilleurs[p.exercice] = Math.max(meilleurs[p.exercice] ?? 0, p.valeur)))
    serieRec = record ? serieRec + 1 : 0
    serieRecMax = Math.max(serieRecMax, serieRec)
  }
  const courses = d.activites.filter((a) => ['running', 'treadmill_running', 'trail_running', 'track_running'].includes(a.type))
  const allure5 = courses.some((a) => (a.distance_km ?? 0) >= 5 && a.duree_min != null && a.duree_min / a.distance_km! < 5)
  const journee6 = [...new Set(d.vie_suivi.map((s) => s.jour))].some((j) => j >= DEBUT_4_MISSIONS && j <= aujourdhui()
    && missionsDuJour(j, d).length >= 6 && scoreJour(d, j) === 1)
  const equilibre = [...new Set(d.journal.map((q) => q.jour))].filter((j) => j >= '2026-11-30').some((j) => scoreJour(d, j) === 1 && seanceFaiteLe(d, j))

  // --- Nouveaux badges (décembre 2026)
  const bestG = best('OAH candlestick bras gauche'), bestD = best('OAH candlestick bras droit')
  const symetrie = Math.min(bestG, bestD) >= 5 && Math.abs(bestG - bestD) <= 1
  const kmParMois: Record<string, number> = {}
  courses.forEach((a) => (kmParMois[a.jour.slice(0, 7)] = (kmParMois[a.jour.slice(0, 7)] ?? 0) + (a.distance_km ?? 0)))
  const kmMoisMax = Math.max(0, ...Object.values(kmParMois))
  const vo2 = Math.max(0, ...(d.forme ?? []).map((f) => f.vo2max ?? 0))
  const pasMax = Math.max(0, ...(d.activite_jour ?? []).map((x) => x.pas ?? 0))
  const multisport = Object.values(sportsParSemaine(d)).some((s) => s.size >= 3)
  const seancesMontre = d.seances.filter((s) => s.id.startsWith('montre-')).length
  const rpeJuste = d.seances.filter((s) => s.rpe != null && s.rpe >= 6 && s.rpe <= 8).length
  const entraineLe = (j: string) => seanceFaiteLe(d, j) || d.activites.some((a) => a.jour === j && !REPOS_ACTIF.includes(a.type))
  const reposRouge = d.recup.filter((r) => r.couleur === '🔴' && r.jour < aujourdhui() && !entraineLe(r.jour)).length
  const horloge = serieCoucherRegulier(d)
  const profondMax = Math.max(0, ...d.sommeil.map((s) => s.profond_min ?? 0))
  const couleurLe = new Map(d.recup.map((r) => [r.jour, r.couleur]))
  const phenix = d.recup.some((r) => r.couleur === '🔴' && (couleurLe.get(decaler(r.jour, 1)) === '🟢' || couleurLe.get(decaler(r.jour, 2)) === '🟢'))
  const mi = comptesMissions(d)
  const nbM = (...ids: string[]) => ids.reduce((t, id) => t + (mi.parId[id] ?? 0), 0)
  const nbC = (...cats: string[]) => cats.reduce((t, c) => t + (mi.parCategorie[c] ?? 0), 0)
  const sobre = serieSobre(d)
  const termines = projetsTermines(d)
  const av = (n: number, but: number, unite = '') => `${Math.min(n, but)}/${but}${unite}`

  // Toi vs le monde (repères sourcés, voir lib/monde.ts)
  const monde = comparaisons(d)
  const pc = (id: string) => monde.find((c) => c.id === id)
  const top10 = monde.filter((c) => c.percentile != null && c.percentile >= 90).length
  const semiReel = pc('course-semi')
  const fcMonde = pc('fc')
  const liste: Brut[] = [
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
    { id: 'notes5', emoji: '📒', nom: 'Carnet bien tenu', desc: '5 exercices notés pour une même séance', ok: notesMax >= 5, avance: `${Math.min(notesMax, 5)}/5` },
    { id: 'progres20', emoji: '📈', nom: 'Ça paye', desc: '+20 % sur un exercice en 30 jours', ok: progres20 },
    { id: 'records3', emoji: '🌋', nom: 'Éruption', desc: 'Un record battu 3 séances d\'affilée', ok: serieRecMax >= 3, avance: `${Math.min(serieRecMax, 3)}/3` },
    { id: 'k10', emoji: '🔟', nom: '10 bornes', desc: 'Courir 10 km d\'une traite', ok: runMax >= 10, avance: `${runMax.toFixed(1).replace('.', ',')}/10 km` },
    { id: 'allure5', emoji: '🚀', nom: 'Fusée', desc: 'Courir 5 km ou plus sous 5\'00/km de moyenne', ok: allure5 },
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
    { id: 'journee6', domaine: 'vie', emoji: '🎰', nom: 'Six sur six', desc: 'Une journée parfaite avec 6 missions', ok: journee6 },
    // --- Toi vs le monde
    { id: 'monde-top10', emoji: '🌍', nom: 'Top 10 % mondial', desc: 'Un indicateur dans le top 10 % (VO2max, course, VFC…)', ok: top10 >= 1 },
    { id: 'monde-triple', emoji: '👑', nom: 'Triple menace', desc: 'Top 10 % sur 3 indicateurs en même temps', ok: top10 >= 3, avance: `${Math.min(top10, 3)}/3` },
    { id: 'monde-vo2', emoji: '🫁', nom: 'Moteur d\'élite', desc: 'VO2max dans le top 5 % de ta tranche d\'âge', ok: (pc('vo2max')?.percentile ?? 0) >= 95 },
    { id: 'monde-semi', emoji: '🏅', nom: 'Semi d\'élite amateur', desc: 'Un vrai semi (21,1 km) dans le top 10 % des finishers', ok: !!semiReel && !semiReel.estime && (semiReel.percentile ?? 0) >= 90 },
    { id: 'coeur-athlete', emoji: '❤️', nom: 'Cœur d\'athlète', desc: 'FC au repos sous 50 bpm (moyenne sur 7 jours)', ok: (fcMonde?.rang ?? '').startsWith('Cœur') },
    // --- Premiers pas (Fer) : faciles, pour marquer chaque progrès dès qu'il arrive
    { id: 'qcm1', emoji: '📝', nom: 'Premier check-up', desc: 'Remplir ton premier QCM du matin', ok: d.journal.length >= 1 },
    { id: 'record1', emoji: '📈', nom: 'Premier record', desc: 'Battre ton premier record personnel', ok: records(d) >= 1 },
    { id: 'k5', emoji: '👟', nom: '5 bornes', desc: 'Courir 5 km d\'une traite', ok: runMax >= 5, avance: `${runMax.toFixed(1).replace('.', ',')}/5 km` },
    { id: 'nuit1', emoji: '🛏️', nom: 'Bonne nuit', desc: 'Une nuit de 7h30 ou plus', ok: d.sommeil.some((s) => (s.duree_totale_min ?? 0) >= 450) },
    { id: 'vert1', emoji: '🟢', nom: 'Feu vert', desc: 'Une récupération dans le vert', ok: d.recup.some((r) => r.score >= 67) },
    { id: 'straddle4', emoji: '🤸', nom: 'Straddle 4 s', desc: '4 secondes de straddle planche', ok: best('Straddle planche') >= 4, avance: `${best('Straddle planche')}/4 s` },
    { id: 'candle4', emoji: '🕯️', nom: 'Première flamme', desc: 'Candlestick 4 s sur chaque bras', ok: candle >= 4, avance: `${candle}/4 s` },
    { id: 'hspu14', emoji: '🙃', nom: '14 HSPU', desc: '14 HSPU d\'affilée (un de plus que ton record de départ)', ok: best("HSPU d'affilée") >= 14, avance: `${best("HSPU d'affilée")}/14` },
    { id: 'halflay1', emoji: '🦵', nom: 'Half-lay', desc: 'Ton premier half-lay tenu (1 s propre)', ok: best('Half-lay planche') >= 1 },
    // --- Sport : nouveaux
    { id: 'symetrie', emoji: '⚖️', nom: 'Ambidextre', desc: 'Candlestick 5 s ou plus sur chaque bras, avec 1 s d\'écart maximum entre les deux', ok: symetrie },
    { id: 'km100', emoji: '💯', nom: 'Centurion du bitume', desc: '100 km courus dans le même mois', ok: kmMoisMax >= 100, avance: av(Math.round(kmMoisMax), 100, ' km') },
    { id: 'vo2-60', emoji: '🫀', nom: 'Moteur V8', desc: 'VO2max de 60 ou plus', ok: vo2 >= 60, avance: vo2 ? av(vo2, 60) : undefined },
    { id: 'pas20k', emoji: '👣', nom: 'Arpenteur', desc: '20 000 pas en une journée', ok: pasMax >= 20000, avance: av(Math.round(pasMax / 1000), 20, 'k pas') },
    { id: 'multisport', emoji: '🎽', nom: 'Couteau suisse', desc: '3 sports différents dans la même semaine (calisthénie, course, autre…)', ok: multisport },
    { id: 'seance-montre', emoji: '⌚', nom: 'Au poignet', desc: 'Faire une séance guidée par ta montre', ok: seancesMontre >= 1 },
    { id: 'montre10', emoji: '🛰️', nom: 'Pilote automatique', desc: '10 séances guidées par ta montre', ok: seancesMontre >= 10, avance: av(seancesMontre, 10) },
    { id: 'rpe-juste', emoji: '🎯', nom: 'Bien dosé', desc: '10 séances notées entre 6 et 8 d\'effort : dur, mais pas destructeur', ok: rpeJuste >= 10, avance: av(rpeJuste, 10) },
    { id: 'repos-rouge', emoji: '🛑', nom: 'À l\'écoute', desc: 'Récup rouge : tu t\'es reposé au lieu de forcer (3 fois)', ok: reposRouge >= 3, avance: av(reposRouge, 3) },
    { id: 'horloge', emoji: '🕰️', nom: 'Horloge suisse', desc: '7 nuits d\'affilée couché dans la même fenêtre de 45 min', ok: horloge >= 7, avance: av(horloge, 7) },
    { id: 'abysses', emoji: '🌌', nom: 'Abysses', desc: '2 h de sommeil profond en une nuit', ok: profondMax >= 120, avance: av(Math.round(profondMax), 120, ' min') },
    { id: 'phenix', emoji: '🐦‍🔥', nom: 'Phénix', desc: 'Passer d\'une récup rouge à une récup verte en 2 jours', ok: phenix },
    // --- Vie : nouveaux (ton profil : finance, IA, anglais, intelligence émotionnelle, discipline)
    { id: 'lecteur', domaine: 'vie', emoji: '📖', nom: 'Rat de bibliothèque', desc: 'La mission « Lire 20 min » réussie 20 fois', ok: nbM('lecture') >= 20, avance: av(nbM('lecture'), 20) },
    { id: 'apprenant', domaine: 'vie', emoji: '🧠', nom: 'Polymathe', desc: '25 missions Carrière réussies (apprendre, podcast, anglais, IA…)', ok: nbC('Carrière') >= 25, avance: av(nbC('Carrière'), 25) },
    { id: 'veille', domaine: 'vie', emoji: '📊', nom: 'Analyste', desc: '20 veilles : presse éco, marchés ou note d\'analyse', ok: nbM('presse', 'marches', 'h-note-marche') >= 20, avance: av(nbM('presse', 'marches', 'h-note-marche'), 20) },
    { id: 'anglais', domaine: 'vie', emoji: '🇬🇧', nom: 'Fluent', desc: '15 missions d\'anglais réussies', ok: nbM('anglais', 'h-anglais') >= 15, avance: av(nbM('anglais', 'h-anglais'), 15) },
    { id: 'ia', domaine: 'vie', emoji: '🤖', nom: 'Augmenté', desc: '10 sessions à apprendre ou tester un outil d\'IA', ok: nbM('ia') >= 10, avance: av(nbM('ia'), 10) },
    { id: 'emotion', domaine: 'vie', emoji: '🧭', nom: 'Lucide', desc: '10 émotions notées avec leur déclencheur', ok: nbM('emotion') >= 10, avance: av(nbM('emotion'), 10) },
    { id: 'ie', domaine: 'vie', emoji: '💞', nom: 'Intelligence émotionnelle', desc: '15 missions Social réussies (proches, compliments, service…)', ok: nbC('Social') >= 15, avance: av(nbC('Social'), 15) },
    { id: 'gratitude', domaine: 'vie', emoji: '🙏', nom: 'Reconnaissant', desc: '3 gratitudes écrites, 10 fois', ok: nbM('gratitude') >= 10, avance: av(nbM('gratitude'), 10) },
    { id: 'froid', domaine: 'vie', emoji: '🧊', nom: 'Viking', desc: 'Finir la douche à l\'eau froide, 10 fois', ok: nbM('froid') >= 10, avance: av(nbM('froid'), 10) },
    { id: 'inconfort', domaine: 'vie', emoji: '🔥', nom: 'Zone de croissance', desc: 'Sortir de ta zone de confort, 5 fois', ok: nbM('inconfort') >= 5, avance: av(nbM('inconfort'), 5) },
    { id: 'detox', domaine: 'vie', emoji: '📵', nom: 'Moine digital', desc: '15 missions anti-écrans réussies', ok: nbM('reseaux', 'ecran-loisir', 'ecran-soir', 'h-sans-ecran') >= 15, avance: av(nbM('reseaux', 'ecran-loisir', 'ecran-soir', 'h-sans-ecran'), 15) },
    { id: 'carburant', domaine: 'vie', emoji: '🥦', nom: 'Carburant propre', desc: '30 missions Nutrition réussies', ok: nbC('Nutrition') >= 30, avance: av(nbC('Nutrition'), 30) },
    { id: 'sobre30', domaine: 'vie', emoji: '🚱', nom: 'Esprit clair', desc: '30 jours d\'affilée sans alcool (d\'après tes QCM)', ok: sobre >= 30, avance: av(sobre, 30, ' j') },
    { id: 'arc-en-ciel', domaine: 'vie', emoji: '🌈', nom: 'Vie complète', desc: 'Des missions réussies dans 8 catégories différentes la même semaine', ok: mi.maxCategories >= 8, avance: av(mi.maxCategories, 8) },
    { id: 'frugal', domaine: 'vie', emoji: '💸', nom: 'Frugal', desc: 'Réussir 4 fois la mission « jours sans dépense superflue »', ok: nbM('h-depenses') >= 4, avance: av(nbM('h-depenses'), 4) },
    { id: 'gestion', domaine: 'vie', emoji: '💰', nom: 'Gestion du risque', desc: 'Terminer le défi « Mois des finances »', ok: termines.has('budget') },
    { id: 'couverture', domaine: 'vie', emoji: '🛟', nom: 'Couverture parfaite', desc: 'Terminer la quête « Un fonds d\'urgence »', ok: termines.has('urgence') },
    { id: 'orateur', domaine: 'vie', emoji: '🎤', nom: 'Orateur', desc: 'Terminer la quête « Prendre la parole »', ok: termines.has('parole') },
    { id: 'polyglotte', domaine: 'vie', emoji: '🗣️', nom: 'Polyglotte', desc: 'Terminer la quête « Les bases d\'une langue »', ok: termines.has('langue') },
    { id: 'entrepreneur', domaine: 'vie', emoji: '🚀', nom: 'Entrepreneur', desc: 'Terminer la quête « Lancer un projet perso »', ok: termines.has('side') },
  ]
  const tous: Badge[] = [
    ...liste.map((b) => ({ ...b, rarete: RARETE[b.id] ?? 'commun', secret: SECRETS[b.id], collection: COLLECTION_DE[b.id] })),
    ...badgesLimites(d),
  ]
  return tous.map((b) => ({ ...b, progres: b.ok ? 1 : progresDe(b.avance) }))
}

const REPOS_ACTIF = ['meditation', 'breathwork', 'walking', 'casual_walking']

// --- Collections : des familles de badges. Tout compléter = un titre à porter + un bonus d'XP
export interface Collection {
  id: string; emoji: string; nom: string; titre: string; couleur: string; domaine: 'sport' | 'vie'; ids: string[]; xp: number
}
export const COLLECTIONS: Collection[] = [
  { id: 'gravite', emoji: '🦅', nom: 'Défi à la gravité', titre: 'Défieur de gravité', couleur: '#3ddc97', domaine: 'sport', xp: 500,
    ids: ['straddle4', 'candle4', 'hspu14', 'halflay1', 'candle5', 'symetrie', 'straddle10', 'full'] },
  { id: 'records', emoji: '🏆', nom: 'Chasseur de records', titre: 'Chasseur', couleur: '#e6c178', domaine: 'sport', xp: 300,
    ids: ['record1', 'records10', 'records3', 'progres20', 'tension'] },
  { id: 'fond', emoji: '🏃', nom: 'Le fond', titre: 'Marathonien', couleur: '#5aa9f0', domaine: 'sport', xp: 500,
    ids: ['k5', 'k10', 'semi', 'km30', 'marathon', 'allure5', 'km100', 'vo2-60'] },
  { id: 'aventure', emoji: '🧭', nom: 'Esprit d\'aventure', titre: 'Aventurier', couleur: '#f0a35e', domaine: 'sport', xp: 300,
    ids: ['multisport', 'double', 'retour', 'leve-tot', 'minuit', 'pas20k', 'planb'] },
  { id: 'recup', emoji: '🌙', nom: 'Science de la récup', titre: 'Maître de la récup', couleur: '#9888f0', domaine: 'sport', xp: 500,
    ids: ['nuit1', 'vert1', 'dormeur', 'recup90', 'coeur-athlete', 'repos-rouge', 'horloge', 'abysses', 'phenix', 'zen'] },
  { id: 'machine', emoji: '⚙️', nom: 'La machine', titre: 'Machine de guerre', couleur: '#aeb4bd', domaine: 'sport', xp: 400,
    ids: ['premiere', 'qcm1', 'qcm7', 'seance-montre', 'montre10', 'series100', 'notes5', 'parfaite', 'rpe-juste'] },
  { id: 'monde', emoji: '🌍', nom: 'Toi vs le monde', titre: 'Top mondial', couleur: '#3fc9bb', domaine: 'sport', xp: 400,
    ids: ['monde-top10', 'monde-triple', 'monde-vo2', 'monde-semi'] },
  { id: 'discipline', emoji: '🔥', nom: 'Discipline', titre: 'Inébranlable', couleur: '#f0a35e', domaine: 'vie', xp: 500,
    ids: ['premiere-mission', 'journee-parfaite', 'serie3', 'serie7', 'serie30', 'centurion', 'zero-rate', 'journee6', 'equilibre', 'carburant'] },
  { id: 'stoique', emoji: '🧘', nom: 'Esprit d\'acier', titre: 'Stoïcien', couleur: '#9888f0', domaine: 'vie', xp: 400,
    ids: ['froid', 'inconfort', 'detox', 'gratitude', 'emotion', 'sobre30', 'lecteur'] },
  { id: 'desk', emoji: '📊', nom: 'Desk de marché', titre: 'Quant', couleur: '#3fc9bb', domaine: 'vie', xp: 400,
    ids: ['veille', 'anglais', 'ia', 'apprenant', 'frugal', 'gestion', 'couverture'] },
  { id: 'leader', emoji: '🤝', nom: 'Leadership', titre: 'Leader', couleur: '#e6c178', domaine: 'vie', xp: 500,
    ids: ['ie', 'hebdo', 'semaine', 'etape', 'mois', 'arc-en-ciel', 'orateur', 'polyglotte', 'entrepreneur'] },
]
const COLLECTION_DE: Record<string, string> = Object.fromEntries(COLLECTIONS.flatMap((c) => c.ids.map((id) => [id, c.id])))

export interface EtatCollection extends Collection { obtenus: number; total: number; complete: boolean }
export function collections(liste: Badge[]): EtatCollection[] {
  const ok = new Set(liste.filter((b) => b.ok).map((b) => b.id))
  return COLLECTIONS.map((c) => {
    const obtenus = c.ids.filter((id) => ok.has(id)).length
    return { ...c, obtenus, total: c.ids.length, complete: obtenus === c.ids.length }
  })
}

// --- Édition limitée : un badge par mois, à décrocher avant la fin du mois. Raté = perdu pour toujours.
const NOMS_MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
interface ModeleLimite {
  emoji: string; nom: (mois: string) => string; desc: string; cible: number; unite: string; domaine: 'sport' | 'vie'
  valeur: (d: Donnees, debut: string, fin: string) => number
}
const dans = (j: string, debut: string, fin: string) => j >= debut && j <= fin
const joursEntre = (debut: string, fin: string) => { const l: string[] = []; for (let j = debut; j <= fin && j <= aujourdhui(); j = decaler(j, 1)) l.push(j); return l }
const maj = (t: string) => t[0].toUpperCase() + t.slice(1)
const missionsReussies = (d: Donnees, a: string, b: string, cats: string[]) =>
  joursEntre(a, b).filter((j) => j >= DEBUT).reduce((t, j) => t + missionsDuJour(j, d).filter((m) => cats.includes(m.categorie) && faite(d, m, j)).length, 0)
const MODELES_LIMITES: ModeleLimite[] = [
  { emoji: '🔩', nom: (m) => `${maj(m)} de fer`, desc: '15 jours d\'entraînement', cible: 15, unite: 'jours', domaine: 'sport',
    valeur: (d, a, b) => joursEntre(a, b).filter((j) => seanceFaiteLe(d, j) || d.activites.some((x) => x.jour === j && !REPOS_ACTIF.includes(x.type))).length },
  { emoji: '✨', nom: (m) => `${maj(m)} parfait`, desc: '12 journées parfaites (toutes les missions)', cible: 12, unite: 'jours', domaine: 'vie',
    valeur: (d, a, b) => joursEntre(a, b).filter((j) => j >= DEBUT && scoreJour(d, j) === 1).length },
  { emoji: '🌙', nom: (m) => `Les nuits de ${m}`, desc: '18 nuits de 7h30 ou plus', cible: 18, unite: 'nuits', domaine: 'sport',
    valeur: (d, a, b) => d.sommeil.filter((s) => dans(s.jour, a, b) && (s.duree_totale_min ?? 0) >= 450).length },
  { emoji: '🏃', nom: (m) => `Le bitume de ${m}`, desc: '60 km courus', cible: 60, unite: 'km', domaine: 'sport',
    valeur: (d, a, b) => Math.round(d.activites.filter((x) => dans(x.jour, a, b) && x.type.includes('running')).reduce((t, x) => t + (x.distance_km ?? 0), 0)) },
  { emoji: '🧘', nom: (m) => `${maj(m)} zen`, desc: '20 missions Esprit ou Mental réussies', cible: 20, unite: 'missions', domaine: 'vie',
    valeur: (d, a, b) => missionsReussies(d, a, b, ['Esprit', 'Mental']) },
  { emoji: '🏆', nom: (m) => `Les records de ${m}`, desc: '5 records battus', cible: 5, unite: 'records', domaine: 'sport',
    valeur: (d, a, b) => joursRecords(d).filter((j) => dans(j, a, b)).length },
  { emoji: '👣', nom: (m) => `${maj(m)} en marche`, desc: '15 jours à 10 000 pas ou plus', cible: 15, unite: 'jours', domaine: 'sport',
    valeur: (d, a, b) => (d.activite_jour ?? []).filter((x) => dans(x.jour, a, b) && (x.pas ?? 0) >= 10000).length },
  { emoji: '🧠', nom: (m) => `${maj(m)} studieux`, desc: '20 missions Carrière ou Finances réussies', cible: 20, unite: 'missions', domaine: 'vie',
    valeur: (d, a, b) => missionsReussies(d, a, b, ['Carrière', 'Finances']) },
  { emoji: '📝', nom: (m) => `${maj(m)} assidu`, desc: '25 QCM du matin remplis', cible: 25, unite: 'QCM', domaine: 'vie',
    valeur: (d, a, b) => new Set(d.journal.filter((q) => dans(q.jour, a, b)).map((q) => q.jour)).size },
  { emoji: '💚', nom: (m) => `${maj(m)} au vert`, desc: '15 jours de récup dans le vert', cible: 15, unite: 'jours', domaine: 'sport',
    valeur: (d, a, b) => d.recup.filter((r) => dans(r.jour, a, b) && r.score >= 67).length },
  { emoji: '🚱', nom: (m) => `${maj(m)} sobre`, desc: '25 soirées sans alcool (d\'après tes QCM)', cible: 25, unite: 'soirées', domaine: 'vie',
    valeur: (d, a, b) => d.journal.filter((q) => dans(decaler(q.jour, -1), a, b) && !(q.alcool_verres ?? 0)).length },
  { emoji: '⏱️', nom: (m) => `${maj(m)} sous tension`, desc: '60 min de maintien en mode séance', cible: 60, unite: 'min', domaine: 'sport',
    valeur: (d, a, b) => Math.round(tempsSousTension({ ...d, seances: d.seances.filter((s) => dans(s.jour, a, b)) }) / 60) },
]
const PREMIER_MOIS_LIMITE = '2026-12'

function badgesLimites(d: Donnees): Badge[] {
  const auj = aujourdhui(), res: Badge[] = []
  const [a0, m0] = PREMIER_MOIS_LIMITE.split('-').map(Number)
  for (let k = 0; ; k++) {
    const an = a0 + Math.floor((m0 - 1 + k) / 12), mo = ((m0 - 1 + k) % 12) + 1
    const periode = `${an}-${String(mo).padStart(2, '0')}`
    const debut = `${periode}-01`
    if (debut > auj) break
    const fin = finMois(debut)
    const modele = MODELES_LIMITES[k % MODELES_LIMITES.length]
    const mois = NOMS_MOIS[mo - 1]
    const valeur = modele.valeur(d, debut, fin)
    const ok = valeur >= modele.cible
    const enCours = fin >= auj
    const restant = enCours ? Math.round((new Date(fin + 'T12:00').getTime() - new Date(auj + 'T12:00').getTime()) / 86400000) + 1 : 0
    res.push({
      id: `limite-${periode}`, emoji: modele.emoji, nom: modele.nom(mois), domaine: modele.domaine, rarete: 'epique', ok,
      desc: `Édition limitée de ${mois} ${an} : ${modele.desc} avant la fin du mois. Après, il disparaît pour toujours.`,
      avance: `${Math.min(valeur, modele.cible)}/${modele.cible} ${modele.unite}`,
      limite: { periode, mois: `${mois} ${an}`, objectif: modele.desc, fin, restant, expire: !enCours && !ok, enCours, valeur, cible: modele.cible, unite: modele.unite },
    })
  }
  return res
}

// --- Aides des nouveaux badges
/** Combien de fois chaque mission (et chaque catégorie) a été réussie, et le max de catégories en une semaine */
function comptesMissions(d: Donnees) {
  const parId: Record<string, number> = {}, parCategorie: Record<string, number> = {}
  const parSemaine: Record<string, Set<string>> = {}
  const compter = (id: string, cat: string, l: string) => {
    parId[id] = (parId[id] ?? 0) + 1
    parCategorie[cat] = (parCategorie[cat] ?? 0) + 1
    ;(parSemaine[l] ??= new Set()).add(cat)
  }
  const auj = aujourdhui()
  for (let j = DEBUT; j <= auj; j = decaler(j, 1))
    for (const m of missionsDuJour(j, d)) if (faite(d, m, j)) compter(m.id, m.categorie, lundi(j))
  for (let l = lundi(DEBUT); l <= lundi(auj); l = decaler(l, 7))
    for (const m of missionsDeLaSemaine(l)) if (compteHebdo(d, m, l) >= m.cible) compter(m.id, m.categorie, l)
  return { parId, parCategorie, maxCategories: Math.max(0, ...Object.values(parSemaine).map((s) => s.size)) }
}

/** Les défis du mois et quêtes de saison terminés (leurs id) */
function projetsTermines(d: Donnees) {
  const ids = new Set<string>(), vus = new Set<string>()
  for (let j = DEBUT; j <= aujourdhui(); j = decaler(j, 1)) {
    for (const [cle, p] of [[`mois_${clePeriodeMois(j)}`, defiDuMois(j)], [`saison_${clePeriodeSaison(j)}`, queteDeSaison(j)]] as const) {
      if (vus.has(cle)) continue
      vus.add(cle)
      if (etapesFaites(d, cle, p.etapes.length).every(Boolean)) ids.add(p.id)
    }
  }
  return ids
}

/** Plus longue série de jours d'affilée sans alcool (QCM du lendemain matin) */
function serieSobre(d: Donnees) {
  const jours = [...d.journal].sort((a, b) => a.jour.localeCompare(b.jour))
  let best = 0, cur = 0, prec = ''
  for (const q of jours) {
    const sobre = !(q.alcool_verres ?? 0)
    cur = sobre ? (prec && decaler(prec, 1) === q.jour ? cur + 1 : 1) : 0
    prec = q.jour
    best = Math.max(best, cur)
  }
  return best
}

/** Plus longue série de nuits d'affilée couché dans une même fenêtre de 45 min */
function serieCoucherRegulier(d: Donnees) {
  const nuits = d.sommeil.filter((s) => s.coucher).sort((a, b) => a.jour.localeCompare(b.jour))
    .map((s) => { let m = +s.coucher!.slice(11, 13) * 60 + +s.coucher!.slice(14, 16); if (m < 12 * 60) m += 1440; return { jour: s.jour, m } })
  let best = 0
  for (let i = 0; i < nuits.length; i++) {
    let lo = nuits[i].m, hi = nuits[i].m, n = 1
    for (let k = i + 1; k < nuits.length && decaler(nuits[k - 1].jour, 1) === nuits[k].jour; k++) {
      lo = Math.min(lo, nuits[k].m); hi = Math.max(hi, nuits[k].m)
      if (hi - lo > 45) break
      n++
    }
    best = Math.max(best, n)
  }
  return best
}

/** Les sports pratiqués chaque semaine (calisthénie, course, et chaque autre sport) */
function sportsParSemaine(d: Donnees) {
  const res: Record<string, Set<string>> = {}
  const ajouter = (j: string, s: string) => (res[lundi(j)] ??= new Set()).add(s)
  d.seances.forEach((s) => ajouter(s.jour, 'calisthénie'))
  for (const a of d.activites) {
    if (REPOS_ACTIF.includes(a.type)) continue
    ajouter(a.jour, a.type === 'strength_training' ? 'calisthénie' : a.type.includes('running') ? 'course' : a.type)
  }
  return res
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

// --- Trophées à paliers : Fer (facile, juste au-dessus de ton niveau), Bronze, Argent, Or, Platine, Diamant, Mythique
export const NIVEAUX_TROPHEE = [
  { cle: 'fer', nom: 'Fer', couleur: '#9c8578' }, { cle: 'bronze', nom: 'Bronze', couleur: '#cd7f32' }, { cle: 'argent', nom: 'Argent', couleur: '#c0c7d1' },
  { cle: 'or', nom: 'Or', couleur: '#e6c178' }, { cle: 'platine', nom: 'Platine', couleur: '#7fe7ff' }, { cle: 'diamant', nom: 'Diamant', couleur: '#ff7ad9' },
  { cle: 'mythique', nom: 'Mythique', couleur: '#ff4d6d' },
]
export const XP_TROPHEE = [25, 50, 100, 200, 400, 800, 1600]
export type Seuils = [number, number, number, number, number, number, number]
export interface Trophee { id: string; emoji: string; nom: string; desc: string; unite: string; valeur: number; seuils: Seuils; domaine: 'sport' | 'vie' }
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
  const T = (id: string, emoji: string, nom: string, desc: string, unite: string, valeur: number, seuils: Seuils, domaine: 'sport' | 'vie' = 'sport'): Trophee =>
    ({ id, emoji, nom, desc, unite, valeur, seuils, domaine })
  return [
    T('assidu', '💪', 'Assidu', 'Séances de calisthénie', 'séances', nbSeances, [5, 10, 50, 150, 300, 500, 1000]),
    T('bitume', '🏃', 'Bitume', 'Kilomètres courus au total', 'km', Math.round(runs.reduce((t, a) => t + (a.distance_km ?? 0), 0)), [20, 50, 200, 500, 1000, 2000, 4000]),
    T('longue', '🛣️', 'Sortie longue', 'Ta plus longue course', 'km', Math.round(Math.max(0, ...runs.map((a) => a.distance_km ?? 0)) * 10) / 10, [5, 10, 21.1, 30, 42.2, 50, 80]),
    T('straddle', '🤸', 'Straddle', 'Straddle planche tenue', 's', best('Straddle planche'), [4, 5, 7, 10, 15, 20, 30]),
    T('full', '🦅', 'Full planche', 'Full planche tenue', 's', best('Full planche'), [1, 2, 3, 5, 8, 12, 20]),
    T('candle', '🕯️', 'Candlestick', 'OAH candlestick (bras le plus faible)', 's', candle, [4, 5, 7, 10, 15, 20, 30]),
    T('halflay', '🦵', 'Half-lay', 'Half-lay planche tenue', 's', best('Half-lay planche'), [1, 2, 4, 6, 10, 15, 20]),
    T('oah-straddle', '🎯', 'OAH straddle', 'OAH straddle (bras le plus faible)', 's', Math.min(best('OAH straddle bras gauche'), best('OAH straddle bras droit')), [6, 8, 10, 15, 20, 30, 45]),
    T('hspu', '🙃', 'HSPU', 'HSPU d\'affilée', 'reps', best("HSPU d'affilée"), [14, 15, 17, 20, 23, 26, 30]),
    T('tension', '⏱️', 'Sous tension', 'Temps cumulé en maintien (mode séance)', 'min', Math.round(tempsSousTension(d) / 60), [2, 5, 30, 90, 250, 500, 1000]),
    T('records', '🏆', 'Chasseur', 'Records battus', 'records', records(d), [2, 5, 15, 40, 100, 200, 400]),
    T('qcm', '🔥', 'Régulier', 'Plus longue série de QCM', 'jours', plusLongueSerieQcm(d), [3, 7, 30, 90, 180, 365, 730]),
    T('semaines', '📅', 'Plan suivi', 'Semaines parfaites', 'semaines', parfaites, [1, 2, 4, 12, 26, 52, 104]),
    T('nuits', '🌙', 'Dormeur', 'Nuits de 7h30 ou plus', 'nuits', d.sommeil.filter((s) => (s.duree_totale_min ?? 0) >= 450).length, [5, 10, 50, 150, 300, 500, 1000]),
    T('vert', '💚', 'Jours verts', 'Récupérations dans le vert', 'jours', d.recup.filter((r) => r.score >= 67).length, [2, 5, 25, 75, 200, 365, 730]),
    T('coches', '✅', 'Discipline', 'Missions du jour accomplies', 'missions', vie.faites, [10, 25, 150, 600, 1500, 3000, 6000], 'vie'),
    T('chaine', '🔗', 'Chaîne', 'Plus longue série de journées parfaites', 'jours', vie.meilleure, [2, 3, 14, 45, 120, 365, 730], 'vie'),
    T('parfaites', '✨', 'Journées parfaites', 'Journées avec toutes les missions faites', 'jours', vie.parfaites, [1, 3, 10, 50, 150, 365, 730], 'vie'),
    T('hebdos', '📆', 'Missions', 'Missions de la semaine réussies', 'missions', vie.hebdos, [1, 3, 20, 60, 150, 300, 600], 'vie'),
    T('etapes', '🪜', 'Grimpeur', 'Étapes de défis et quêtes validées', 'étapes', vie.etapes, [2, 4, 15, 40, 100, 200, 400], 'vie'),
    T('projets', '🚀', 'Visionnaire', 'Défis du mois et quêtes terminés', 'défis', vie.projets, [1, 2, 4, 10, 20, 40, 80], 'vie'),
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

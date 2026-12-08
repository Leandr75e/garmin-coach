/**
 * La partie "Vie" : c'est l'APP qui choisit tes missions, tu ne choisis pas.
 *  - 6 missions par jour (2 fixes + 4 qui tournent ; 3 avant le 3 décembre 2026), renouvelées à minuit
 *  - 4 missions par semaine (lundi → dimanche)
 *  - 1 défi du mois (4 étapes)
 *  - 1 quête de la saison (3 mois, 6 étapes)
 * Depuis le 9 décembre 2026, tout est relié à TA to-do et à TES objectifs (voir lib/todo.ts) :
 *  - une mission du jour fixe « cocher une tâche de ta to-do »
 *  - une mission de la semaine fixe « avancer sur tes objectifs » (tâches liées + étapes)
 *  - moyen et long terme = le défi/la quête générés + tes propres objectifs (ou des idées adoptées)
 * Les tirages sont fixes pour une date donnée (même résultat sur tous tes appareils)
 * et font le tour de toute la liste avant de répéter une mission.
 * Une mission ratée fait perdre des points : c'est voulu.
 */
import { aujourdhui, decaler, lundi } from './dates.js'
import { PLANNING } from './programme.js'
import type { Donnees, ObjectifVie, SuiviVie } from './types.js'

export const DEBUT = '2026-11-30'   // jour de lancement des missions (rien n'est compté avant)

export const CATEGORIES: Record<string, string> = {
  Santé: '#3ddc97', Sommeil: '#9888f0', Sport: '#5aa9f0', Esprit: '#9888f0', Social: '#e6c178',
  Nutrition: '#f0a35e', Finances: '#3fc9bb', Carrière: '#f0697a', Perso: '#7c828d', Mental: '#7cc4f2',
}

type Test = (d: Donnees, jour: string) => boolean | null
const nuitApres = (d: Donnees, j: string) => d.sommeil.find((s) => s.jour === decaler(j, 1))
const qcmLendemain = (d: Donnees, j: string) => d.journal.find((q) => q.jour === decaler(j, 1))
const AUTO: Record<string, Test> = {
  qcm: (d, j) => d.journal.some((q) => q.jour === j) || (j === aujourdhui() ? null : false),
  plan: (d, j) => {
    if (!PLANNING.A[new Date(j + 'T12:00').getDay()]) return true
    const ok = d.seances.some((s) => s.jour === j) || d.activites.some((a) => a.jour === j && a.type === 'strength_training')
    return ok || (j === aujourdhui() ? null : false)
  },
  coucherSoir: (d, j) => {
    const h = nuitApres(d, j)?.coucher
    if (!h) return null
    const m = +h.slice(11, 13) * 60 + +h.slice(14, 16)
    return m >= 18 * 60 || m <= 30
  },
  sobreSoir: (d, j) => { const q = qcmLendemain(d, j); return q ? !(q.alcool_verres ?? 0) : null },
  ecranSoir: (d, j) => { const q = qcmLendemain(d, j); return q ? !q.ecran_tard : null },
  cafeSoir: (d, j) => { const q = qcmLendemain(d, j); return q ? !q.cafeine_tard : null },
  todo: (d, j) => d.vie_suivi.some((s) => s.id.startsWith('t_') && s.jour === j && s.valeur > 0) || (j === aujourdhui() ? null : false),
  roulette: (_d, j) => (j === aujourdhui() ? null : false),   // pas de mission choisie : ratée à minuit
}

export interface Mission {
  id: string; titre: string; emoji: string; categorie: string; auto?: string; detail?: string; montre?: string
  niveau?: Niveau        // rareté (missions de la roulette)
  roulette?: boolean     // la mission que tu as choisie à la roulette du matin
}
// --- Roulette du matin : 3 cartes dont la rareté est tirée au sort chaque jour (Normale 40 %, Rare 30 %, Épique 20 %,
// Légendaire 10 % par carte : une Légendaire proposée environ un jour sur quatre). Tu en gardes une : plus elle est rare, plus elle rapporte… et plus elle coûte si tu la rates.
export type Niveau = 1 | 2 | 3 | 4
export const NIVEAUX: Record<Niveau, { nom: string; etoiles: string; xp: number; rate: number; couleur: string }> = {
  1: { nom: 'Normale', etoiles: '★', xp: 15, rate: -5, couleur: '#aeb4bd' },
  2: { nom: 'Rare', etoiles: '★★', xp: 30, rate: -10, couleur: '#5aa9f0' },
  3: { nom: 'Épique', etoiles: '★★★', xp: 60, rate: -20, couleur: '#9888f0' },
  4: { nom: 'Légendaire', etoiles: '★★★★', xp: 100, rate: -30, couleur: '#e6c178' },
}
export interface MissionHebdo extends Mission { cible: number; autoCompte?: (d: Donnees, l: string) => number; montreCompte?: (d: Donnees, l: string) => number }

// --- Missions que ta montre peut valider toute seule (tu peux toujours les cocher à la main)
const minutesDe = (d: Donnees, j: string, types: string[]) =>
  (d.activites ?? []).filter((a) => a.jour === j && types.includes(a.type)).reduce((t, a) => t + (a.duree_min ?? 0), 0)
const MARCHE = ['walking', 'hiking', 'casual_walking', 'speed_walking']
const ZEN = ['meditation', 'breathwork']
const SOUPLESSE = ['yoga', 'pilates', 'stretching', 'mobility']
export const MONTRE: Record<string, { test: (d: Donnees, j: string) => boolean; texte: string }> = {
  marche: { texte: '8 000 pas ou 25 min de marche', test: (d, j) => ((d.activite_jour ?? []).find((x) => x.jour === j)?.pas ?? 0) >= 8000 || minutesDe(d, j, MARCHE) >= 25 },
  zen: { texte: 'une méditation de 10 min', test: (d, j) => minutesDe(d, j, ZEN) >= 9.5 },
  souplesse: { texte: '10 min de yoga ou d\'étirements', test: (d, j) => minutesDe(d, j, SOUPLESSE) >= 9.5 },
}
const joursSemaine = (l: string) => Array.from({ length: 7 }, (_, i) => decaler(l, i))
/** Validée par la montre (sans que tu aies rien coché) ? */
export const parMontre = (d: Donnees, m: Mission, j: string) => !!m.montre && !!MONTRE[m.montre]?.test(d, j)
export interface Projet { id: string; titre: string; emoji: string; categorie: string; etapes: string[] }

// --- Missions quotidiennes fixes (tous les jours)
export const QUOTIDIEN_FIXE: Mission[] = [
  { id: 'qcm', titre: 'Remplir le QCM du matin', emoji: '📝', categorie: 'Santé', auto: 'qcm' },
  { id: 'plan', titre: 'Suivre le plan d\'entraînement', emoji: '🏋️', categorie: 'Sport', auto: 'plan', detail: 'jour de repos = validé' },
]
// --- Reliées à ta to-do et à tes objectifs (à partir du 9 décembre 2026)
export const DEBUT_TODO = '2026-12-09'
export const MISSION_TODO: Mission = { id: 'todo', titre: 'Cocher une tâche de ta to-do', emoji: '📋', categorie: 'Perso', auto: 'todo', detail: 'validée dès que tu coches une tâche' }
/** Une étape validée, ou une tâche reliée à un objectif, cochée dans la semaine */
const avanceesObjectifs = (d: Donnees, l: string) => d.vie_suivi.filter((s) => s.valeur > 0 && s.jour >= l && s.jour < decaler(l, 7)
  && (s.id.startsWith('e_') || (s.id.startsWith('t_') && s.note === 'objectif'))).length
export const MISSION_OBJECTIFS: MissionHebdo = { id: 'h-objectifs', titre: 'Avancer sur tes objectifs : tâches ou étapes', emoji: '🎯', categorie: 'Perso', cible: 3, autoCompte: avanceesObjectifs }

// --- Missions quotidiennes qui tournent (3 par jour)
export const QUOTIDIEN: Mission[] = [
  { id: 'eau', titre: 'Boire 2 L d\'eau', emoji: '💧', categorie: 'Santé' },
  { id: 'poignets', titre: '5 min de mobilité des poignets', emoji: '🖐️', categorie: 'Sport' },
  { id: 'respiration', titre: '10 min de méditation ou respiration', emoji: '🧘', categorie: 'Esprit', montre: 'zen' },
  { id: 'lecture', titre: 'Lire 20 min', emoji: '📖', categorie: 'Esprit' },
  { id: 'marche', titre: 'Marcher 30 min dehors', emoji: '🚶', categorie: 'Santé', montre: 'marche' },
  { id: 'legumes', titre: 'Des légumes à chaque repas', emoji: '🥦', categorie: 'Nutrition' },
  { id: 'proteines', titre: 'Protéines à chaque repas', emoji: '🥩', categorie: 'Nutrition' },
  { id: 'reseaux', titre: 'Pas de réseaux sociaux avant midi', emoji: '📵', categorie: 'Mental' },
  { id: 'gratitude', titre: 'Écrire 3 gratitudes', emoji: '🙏', categorie: 'Esprit' },
  { id: 'froid', titre: 'Finir la douche par 1 min d\'eau froide', emoji: '🧊', categorie: 'Mental' },
  { id: 'ranger', titre: 'Ranger ton espace 10 min', emoji: '🧹', categorie: 'Perso' },
  { id: 'proche', titre: 'Envoyer un message à un proche', emoji: '💬', categorie: 'Social' },
  { id: 'apprendre', titre: 'Apprendre un truc nouveau 15 min', emoji: '🧠', categorie: 'Carrière' },
  { id: 'lumiere', titre: '10 min de lumière du jour le matin', emoji: '☀️', categorie: 'Sommeil' },
  { id: 'sucre', titre: 'Zéro sucre ajouté aujourd\'hui', emoji: '🍬', categorie: 'Nutrition' },
  { id: 'pompes', titre: '50 pompes réparties dans la journée', emoji: '💪', categorie: 'Sport' },
  { id: 'gainage', titre: '3 min de gainage (hollow, planche)', emoji: '🧱', categorie: 'Sport' },
  { id: 'demain', titre: 'Planifier ta journée de demain', emoji: '🗒️', categorie: 'Perso' },
  { id: 'compliment', titre: 'Faire un compliment sincère', emoji: '😊', categorie: 'Social' },
  { id: 'inconfort', titre: 'Faire une chose qui te sort de ta zone de confort', emoji: '🔥', categorie: 'Mental' },
  { id: 'ecran-loisir', titre: 'Moins de 2 h d\'écran loisir', emoji: '📱', categorie: 'Mental' },
  { id: 'etirements', titre: '10 min d\'étirements le soir', emoji: '🤸', categorie: 'Sport', montre: 'souplesse' },
  { id: 'podcast', titre: 'Un podcast ou une vidéo qui t\'apprend quelque chose', emoji: '🎧', categorie: 'Carrière' },
  { id: 'coucher-soir', titre: 'Au lit avant 0h30 ce soir', emoji: '🛏️', categorie: 'Sommeil', auto: 'coucherSoir', detail: 'vérifié demain matin par la montre' },
  { id: 'sobre-soir', titre: 'Zéro alcool ce soir', emoji: '🚱', categorie: 'Santé', auto: 'sobreSoir', detail: 'vérifié par le QCM de demain' },
  { id: 'ecran-soir', titre: 'Pas d\'écran au lit ce soir', emoji: '🌙', categorie: 'Sommeil', auto: 'ecranSoir', detail: 'vérifié par le QCM de demain' },
  { id: 'cafe-soir', titre: 'Pas de café après 16h', emoji: '☕', categorie: 'Sommeil', auto: 'cafeSoir', detail: 'vérifié par le QCM de demain' },
]

// --- Missions taillées pour ton profil (finance de marché, IA, anglais, intelligence émotionnelle),
// ajoutées au tirage à partir du 9 décembre 2026 (les jours d'avant gardent leur tirage)
export const DEBUT_PROFIL = '2026-12-09'
export const QUOTIDIEN_PROFIL: Mission[] = [
  { id: 'presse', titre: 'Lire la presse éco 15 min', emoji: '📰', categorie: 'Carrière', detail: 'Les Échos, FT, Bloomberg, The Economist…' },
  { id: 'marches', titre: 'Veille marchés : taux, spreads, volatilité', emoji: '📊', categorie: 'Finances', detail: 'qu\'est-ce qui a bougé, et pourquoi ?' },
  { id: 'anglais', titre: '15 min d\'anglais (podcast, article, à voix haute)', emoji: '🇬🇧', categorie: 'Carrière' },
  { id: 'ia', titre: 'Apprendre ou tester un outil d\'IA 15 min', emoji: '🤖', categorie: 'Carrière' },
  { id: 'emotion', titre: 'Noter une émotion forte du jour et son déclencheur', emoji: '🧭', categorie: 'Esprit', detail: 'l\'intelligence émotionnelle se muscle aussi' },
]

// --- Missions de la roulette du matin (en plus de celles du dessus, rangées par difficulté)
export const QUOTIDIEN_ROULETTE: Mission[] = [
  { id: 'puzzles', titre: '5 puzzles d\'échecs', emoji: '♟️', categorie: 'Esprit', niveau: 1 },
  { id: 'album', titre: 'Écouter un album en entier, sans rien faire d\'autre', emoji: '💿', categorie: 'Esprit', niveau: 1 },
  { id: 'veille-quant', titre: 'Lire 3 posts de pros (quant, marchés) et en retenir une idée', emoji: '💼', categorie: 'Carrière', niveau: 1 },
  { id: 'python', titre: '30 min de Python (exercice ou mini-projet)', emoji: '🐍', categorie: 'Carrière', niveau: 2 },
  { id: 'echecs', titre: 'Une partie d\'échecs classée, puis analyser ta plus grosse erreur', emoji: '♞', categorie: 'Esprit', niveau: 2 },
  { id: 'musique', titre: '20 min de musique (jouer, composer ou apprendre)', emoji: '🎹', categorie: 'Esprit', niveau: 2 },
  { id: 'vente', titre: 'Mettre 2 objets en vente', emoji: '🏷️', categorie: 'Finances', niveau: 2 },
  { id: 'mobilite', titre: '15 min de mobilité épaules et hanches', emoji: '🦴', categorie: 'Sport', niveau: 2 },
  { id: 'expliquer', titre: 'Expliquer un concept de finance en 2 min, à voix haute', emoji: '🗣️', categorie: 'Carrière', niveau: 2 },
  { id: 'deepwork', titre: '1 h de deep work sur ton projet quant, téléphone dans une autre pièce', emoji: '🧮', categorie: 'Carrière', niveau: 3 },
  { id: 'site', titre: '45 min sur ton site web', emoji: '🌐', categorie: 'Carrière', niveau: 3 },
  { id: 'zero-ecran', titre: 'Zéro écran loisir de toute la journée', emoji: '📵', categorie: 'Mental', niveau: 3 },
  { id: 'pompes100', titre: '100 pompes réparties dans la journée', emoji: '💥', categorie: 'Sport', niveau: 3 },
  { id: 'lire50', titre: 'Lire 50 pages', emoji: '📚', categorie: 'Esprit', niveau: 3 },
  { id: 'anglais-oral', titre: '5 min en anglais à voix haute sur l\'actu des marchés (enregistré)', emoji: '🎙️', categorie: 'Carrière', niveau: 3 },
  { id: 'inconnu', titre: 'Engager la conversation avec un inconnu', emoji: '🤝', categorie: 'Social', niveau: 3 },
  { id: 'echecs3', titre: '3 parties d\'échecs classées, chacune analysée', emoji: '🏆', categorie: 'Esprit', niveau: 3 },
  // Légendaires : rares, longues, et elles comptent
  { id: 'l-matin', titre: 'Matin de légende : debout avant 7 h, sport et douche froide avant 9 h', emoji: '🌄', categorie: 'Sport', niveau: 4 },
  { id: 'l-deepwork', titre: '3 h de deep work sur un projet, téléphone éteint', emoji: '🧠', categorie: 'Carrière', niveau: 4 },
  { id: 'l-ascete', titre: 'Zéro écran loisir, zéro sucre, au lit avant minuit', emoji: '🗿', categorie: 'Mental', niveau: 4 },
  { id: 'l-skill', titre: '45 min de skill work en plus du plan (OAH, planche, équilibres)', emoji: '🤸', categorie: 'Sport', niveau: 4 },
  { id: 'l-echecs', titre: '5 parties d\'échecs classées analysées et 20 puzzles', emoji: '👑', categorie: 'Esprit', niveau: 4 },
  { id: 'l-pitch', titre: 'Présenter ton projet quant en anglais (5 min, enregistré), puis te réécouter', emoji: '🎤', categorie: 'Carrière', niveau: 4 },
  { id: 'l-sortie', titre: 'Organiser une sortie avec des amis aujourd\'hui', emoji: '🥂', categorie: 'Social', niveau: 4 },
]
// Rareté des missions qui existaient déjà (2 = rare par défaut)
const NIVEAU_DE: Record<string, Niveau> = {
  eau: 1, poignets: 1, gratitude: 1, ranger: 1, proche: 1, lumiere: 1, compliment: 1, legumes: 1, proteines: 1, demain: 1, emotion: 1, podcast: 1,
  froid: 3, inconfort: 3, sucre: 3,
}
export const niveauDe = (m: Mission): Niveau => m.niveau ?? NIVEAU_DE[m.id] ?? 2

// --- Missions de la semaine
const nuits = (d: Donnees, l: string) => d.sommeil.filter((s) => s.jour >= l && s.jour < decaler(l, 7) && (s.duree_totale_min ?? 0) >= 450).length
const seancesPlan = (d: Donnees, l: string) => Array.from({ length: 7 }, (_, i) => decaler(l, i))
  .filter((j) => PLANNING.A[new Date(j + 'T12:00').getDay()] && (d.seances.some((s) => s.jour === j) || d.activites.some((a) => a.jour === j && a.type === 'strength_training'))).length
export const HEBDO_FIXE: MissionHebdo[] = [
  { id: 'h-plan', titre: 'Faire les 4 séances du plan', emoji: '🏋️', categorie: 'Sport', cible: 4, autoCompte: seancesPlan },
  { id: 'h-nuits', titre: '4 nuits de 7h30 ou plus', emoji: '😴', categorie: 'Sommeil', cible: 4, autoCompte: nuits },
]
export const HEBDO: MissionHebdo[] = [
  { id: 'h-amis', titre: 'Voir des amis', emoji: '👥', categorie: 'Social', cible: 2 },
  { id: 'h-cuisine', titre: 'Cuisiner maison', emoji: '🍳', categorie: 'Nutrition', cible: 4 },
  { id: 'h-nature', titre: 'Une sortie nature', emoji: '🌳', categorie: 'Perso', cible: 1, montreCompte: (d, l) => joursSemaine(l).filter((j) => minutesDe(d, j, ['hiking', 'trail_running']) >= 30).length },
  { id: 'h-famille', titre: 'Appeler la famille', emoji: '📞', categorie: 'Social', cible: 1 },
  { id: 'h-apprendre', titre: 'Sessions d\'apprentissage de 30 min', emoji: '🧠', categorie: 'Carrière', cible: 3 },
  { id: 'h-lecture', titre: 'Lire un chapitre', emoji: '📚', categorie: 'Esprit', cible: 3 },
  { id: 'h-admin', titre: 'Régler une tâche admin qui traîne', emoji: '📂', categorie: 'Perso', cible: 1 },
  { id: 'h-depenses', titre: 'Jours sans dépense superflue', emoji: '💸', categorie: 'Finances', cible: 3 },
  { id: 'h-creatif', titre: 'Une activité créative', emoji: '🎨', categorie: 'Esprit', cible: 1 },
  { id: 'h-service', titre: 'Rendre service à quelqu\'un', emoji: '🤝', categorie: 'Social', cible: 1 },
  { id: 'h-meditation', titre: 'Méditer 10 min', emoji: '🧘', categorie: 'Esprit', cible: 4, montreCompte: (d, l) => joursSemaine(l).filter((j) => minutesDe(d, j, ZEN) >= 9.5).length },
  { id: 'h-sans-ecran', titre: 'Une soirée sans écran', emoji: '📵', categorie: 'Mental', cible: 1 },
  { id: 'h-bilan', titre: 'Faire le bilan de ta semaine (10 min)', emoji: '🗓️', categorie: 'Perso', cible: 1 },
  { id: 'h-nouveau', titre: 'Essayer quelque chose de nouveau', emoji: '✨', categorie: 'Mental', cible: 1 },
  { id: 'h-menage', titre: 'Grand rangement d\'une pièce', emoji: '🧽', categorie: 'Perso', cible: 1 },
  { id: 'h-sobre', titre: 'Soirées sans alcool', emoji: '🚱', categorie: 'Santé', cible: 5 },
  { id: 'h-recettes', titre: 'Tester une nouvelle recette', emoji: '🥘', categorie: 'Nutrition', cible: 1 },
  { id: 'h-reseau', titre: 'Recontacter quelqu\'un de perdu de vue', emoji: '📇', categorie: 'Carrière', cible: 1 },
]

// Missions de la semaine ajoutées pour ton profil, à partir de la semaine du 14 décembre 2026
export const DEBUT_HEBDO_PROFIL = '2026-12-14'
export const HEBDO_PROFIL: MissionHebdo[] = [
  { id: 'h-note-marche', titre: 'Écrire une note d\'analyse marchés (1 page)', emoji: '🗞️', categorie: 'Finances', cible: 1 },
  { id: 'h-anglais', titre: 'Sessions d\'anglais de 20 min', emoji: '🇬🇧', categorie: 'Carrière', cible: 3 },
  { id: 'h-projet-quant', titre: 'Avancer 1 h sur un projet quant / code', emoji: '🧮', categorie: 'Carrière', cible: 1 },
  { id: 'h-sport-nouveau', titre: 'Un sport hors calisthénie (course, natation, vélo…)', emoji: '🏊', categorie: 'Sport', cible: 1,
    montreCompte: (d, l) => joursSemaine(l).filter((j) => (d.activites ?? []).some((a) => a.jour === j && !['strength_training', 'meditation', 'breathwork', 'walking', 'casual_walking'].includes(a.type))).length },
  // Rework du 14 décembre 2026 : échecs, Python, site web, musique, portefeuille, influence, carrière
  { id: 'h-echecs', titre: 'Parties d\'échecs classées, en analysant ta plus grosse erreur', emoji: '♟️', categorie: 'Esprit', cible: 3 },
  { id: 'h-puzzles', titre: 'Séries de 10 puzzles d\'échecs', emoji: '🧩', categorie: 'Esprit', cible: 4 },
  { id: 'h-python', titre: 'Sessions de Python de 30 min', emoji: '🐍', categorie: 'Carrière', cible: 3 },
  { id: 'h-site', titre: 'Avancer 1 h sur ton site web', emoji: '🌐', categorie: 'Carrière', cible: 1 },
  { id: 'h-musique', titre: 'Sessions de musique de 20 min (jouer, composer, apprendre)', emoji: '🎹', categorie: 'Esprit', cible: 2 },
  { id: 'h-vinted', titre: 'Mettre en vente 3 objets qui dorment (Vinted, Leboncoin…)', emoji: '🏷️', categorie: 'Finances', cible: 1 },
  { id: 'h-portefeuille', titre: 'Revue de ton portefeuille : risque, volatilité, allocation', emoji: '💹', categorie: 'Finances', cible: 1 },
  { id: 'h-papier', titre: 'Lire un papier de recherche (quant, macro, gestion d\'actifs)', emoji: '📑', categorie: 'Carrière', cible: 1 },
  { id: 'h-influence', titre: 'Repérer une technique de persuasion dans la vraie vie et la noter', emoji: '🕵️', categorie: 'Mental', cible: 2 },
  { id: 'h-mentor', titre: 'Échanger avec quelqu\'un du métier (café, appel, message)', emoji: '☕', categorie: 'Carrière', cible: 1 },
  { id: 'h-journal', titre: 'Écrire une page de journal (ou une lettre à toi-même)', emoji: '✉️', categorie: 'Esprit', cible: 2 },
  { id: 'h-skill', titre: 'Filmer une figure et analyser ta technique', emoji: '🎥', categorie: 'Sport', cible: 1 },
  { id: 'h-zone2', titre: 'Une sortie course de 40 min tranquille (zone 2)', emoji: '🫁', categorie: 'Sport', cible: 1,
    montreCompte: (d, l) => joursSemaine(l).filter((j) => minutesDe(d, j, ['running', 'treadmill_running', 'trail_running']) >= 38).length },
  { id: 'h-mobilite', titre: 'Séances de mobilité épaules et hanches (15 min)', emoji: '🦴', categorie: 'Sport', cible: 3 },
]

// --- Défis du mois (moyen terme) : une étape par semaine
export const MOIS_PROJETS: Projet[] = [
  { id: 'budget', titre: 'Mois des finances', emoji: '💰', categorie: 'Finances', etapes: ['Noter toutes tes dépenses pendant 7 jours', 'Fixer un budget par catégorie', 'Mettre en place un virement d\'épargne automatique', 'Faire le bilan : combien économisé ?'] },
  { id: 'livre', titre: 'Lire un livre en entier', emoji: '📚', categorie: 'Esprit', etapes: ['Choisir le livre', 'Atteindre 25 %', 'Atteindre 60 %', 'Le finir et noter 3 idées clés'] },
  { id: 'recettes', titre: 'Maîtriser 4 nouvelles recettes', emoji: '👨‍🍳', categorie: 'Nutrition', etapes: ['Recette 1 (riche en protéines)', 'Recette 2 (batch cooking)', 'Recette 3 (légumes)', 'Recette 4 (pour impressionner)'] },
  { id: 'competence', titre: 'Apprendre une compétence', emoji: '🧠', categorie: 'Carrière', etapes: ['Choisir la compétence et un cours', 'Finir le 1er quart', 'Finir la moitié', 'Créer un mini-projet avec'] },
  { id: 'desencombrer', titre: 'Désencombrer ta vie', emoji: '🧹', categorie: 'Perso', etapes: ['Vêtements : trier et donner', 'Bureau et papiers', 'Téléphone : apps et photos', 'Abonnements inutiles résiliés'] },
  { id: 'reseau', titre: 'Entretenir ton réseau', emoji: '🤝', categorie: 'Social', etapes: ['Recontacter 2 anciens amis', 'Un café avec quelqu\'un d\'inspirant', 'Aider quelqu\'un dans son projet', 'Organiser une soirée'] },
  { id: 'routine', titre: 'Construire ta routine du matin', emoji: '🌅', categorie: 'Mental', etapes: ['Définir ta routine idéale (15 min)', 'La tenir 5 jours sur 7', 'La tenir 6 jours sur 7', 'Une semaine parfaite'] },
  { id: 'detox', titre: 'Détox numérique', emoji: '📵', categorie: 'Mental', etapes: ['Mesurer ton temps d\'écran', 'Désactiver les notifications inutiles', 'Pas de téléphone au lit 7 jours', 'Diviser ton temps d\'écran par 2'] },
  { id: 'sommeil', titre: 'Mois du sommeil', emoji: '😴', categorie: 'Sommeil', etapes: ['Heure de coucher fixe choisie', 'Chambre optimisée (noir, frais)', '5 nuits de 7h30 dans la semaine', 'Dette de sommeil sous 2 h'] },
  { id: 'nutrition', titre: 'Mois de la nutrition', emoji: '🥗', categorie: 'Nutrition', etapes: ['Calculer tes besoins en protéines', 'Une semaine à 100 % des protéines', 'Zéro boisson sucrée 7 jours', 'Préparer tes repas 1 semaine'] },
]

// --- Quêtes de la saison (long terme, 3 mois)
export const SAISON_PROJETS: Projet[] = [
  { id: 'langue', titre: 'Les bases d\'une langue', emoji: '🗣️', categorie: 'Carrière', etapes: ['Choisir la langue et une méthode', '30 jours d\'affilée', '500 mots de vocabulaire', 'Comprendre un épisode sous-titré', 'Une conversation de 10 min', 'Une conversation de 30 min'] },
  { id: 'side', titre: 'Lancer un projet perso', emoji: '🚀', categorie: 'Carrière', etapes: ['Lister 5 idées et en choisir une', 'Écrire le plan en une page', 'Une première version', 'Le montrer à 5 personnes', 'L\'améliorer avec leurs retours', 'Le lancer publiquement'] },
  { id: 'urgence', titre: 'Un fonds d\'urgence', emoji: '🛟', categorie: 'Finances', etapes: ['Calculer un mois de dépenses', 'Ouvrir un livret dédié', 'Épargner 25 %', 'Épargner 50 %', 'Épargner 75 %', 'Un mois de dépenses de côté'] },
  { id: 'aventure', titre: 'Organiser une aventure', emoji: '🏕️', categorie: 'Perso', etapes: ['Choisir la destination', 'Fixer le budget', 'Trouver les compagnons', 'Tout réserver', 'Préparer le sac', 'Partir !'] },
  { id: 'parole', titre: 'Prendre la parole', emoji: '🎤', categorie: 'Carrière', etapes: ['Choisir un sujet que tu maîtrises', 'S\'enregistrer 5 min', 'Présenter devant 2 amis', 'Améliorer avec leurs retours', 'Présenter devant un groupe', 'Le refaire sans notes'] },
  { id: 'sante', titre: 'Le grand bilan santé', emoji: '🩺', categorie: 'Santé', etapes: ['Prise de rendez-vous médecin', 'Prise de sang complète', 'Dentiste', 'Bilan kiné poignets et épaules', 'Corriger un point faible', 'Refaire le point'] },
  { id: 'creer', titre: 'Créer quelque chose', emoji: '🎨', categorie: 'Esprit', etapes: ['Choisir un domaine (musique, dessin, vidéo…)', 'Une première création', '5 créations', 'Partager une création', '10 créations', 'Ta meilleure œuvre'] },
  { id: 'social', titre: 'Élargir ton cercle', emoji: '🌐', categorie: 'Social', etapes: ['Rejoindre un groupe ou club', 'Y aller 3 fois', 'Rencontrer 5 nouvelles personnes', 'Organiser une sortie avec eux', 'Garder le contact 1 mois', 'Un nouvel ami proche'] },
]

// --- Quêtes de la saison à partir de 2027 (taillées pour ton profil ; la saison en cours garde sa quête)
export const DEBUT_SAISON_V2 = '2027-T1'
export const SAISON_PROJETS_V2: Projet[] = [
  ...SAISON_PROJETS,
  { id: 'echecs1000', titre: 'Atteindre 1000 Elo aux échecs', emoji: '♟️', categorie: 'Esprit', etapes: ['Jouer 10 parties classées pour avoir un Elo', 'Apprendre une ouverture avec les blancs et une avec les noirs', '100 puzzles résolus', 'Atteindre 800 Elo', 'Atteindre 900 Elo', 'Atteindre 1000 Elo'] },
  { id: 'python', titre: 'Apprendre Python', emoji: '🐍', categorie: 'Carrière', etapes: ['Les bases (variables, boucles, fonctions)', 'Lire et écrire des fichiers (CSV, JSON)', 'pandas et numpy', 'Un script qui t\'est utile au quotidien', 'Un mini-projet finance (volatilité, GARCH…)', 'Le publier sur GitHub'] },
  { id: 'site', titre: 'Créer ton site web', emoji: '🌐', categorie: 'Carrière', etapes: ['Définir le but et 3 pages', 'Une maquette sur papier', 'Choisir l\'outil (code ou sans code)', 'La page d\'accueil en ligne', 'Ajouter tes projets', 'Partager le lien'] },
  { id: 'avenir', titre: 'Clarifier ton avenir pro', emoji: '🧭', categorie: 'Carrière', etapes: ['Lister 3 voies possibles (structuration, quant…)', 'Parler à 2 pros de chaque voie', 'Les comparer avec une grille (intérêt, salaire, mode de vie)', 'Choisir une direction', 'Un plan d\'action sur 6 mois', 'Première candidature ou premier projet lancé'] },
  { id: 'influence', titre: 'Persuasion et influence', emoji: '🕵️', categorie: 'Mental', etapes: ['Lire un livre de référence (Cialdini, Influence)', 'Repérer 10 techniques dans la vraie vie', 'Apprendre à les détecter et à t\'en protéger', 'Préparer un pitch de 2 min convaincant', 'Le tester sur 3 personnes', 'Faire le bilan'] },
  { id: 'portefeuille', titre: 'Une gestion de portefeuille de pro', emoji: '💹', categorie: 'Finances', etapes: ['Écrire ta stratégie en une page', 'Mesurer ta volatilité (GARCH)', 'Backtester tes règles', 'Fixer tes règles de rééquilibrage', 'Un tableau de bord de suivi', 'La première revue trimestrielle'] },
  { id: 'morceau', titre: 'Un morceau de musique de A à Z', emoji: '🎵', categorie: 'Esprit', etapes: ['Choisir le morceau (ou l\'idée)', 'Apprendre ou composer le début', 'La moitié', 'Le morceau entier', 'L\'enregistrer', 'Le faire écouter'] },
]

// --- Tirages : une permutation par "cycle" pour faire le tour de la liste sans répétition
function aleatoire(graine: number) {
  return () => { graine |= 0; graine = (graine + 0x6d2b79f5) | 0; let t = Math.imul(graine ^ (graine >>> 15), 1 | graine)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
function melanger<T>(liste: T[], graine: number): T[] {
  const r = aleatoire(graine), l = [...liste]
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]] }
  return l
}
function tirage<T>(liste: T[], index: number, combien: number, sel: number): T[] {
  const parCycle = Math.floor(liste.length / combien)
  const cycle = Math.floor(index / parCycle), pos = index % parCycle
  return melanger(liste, cycle * 7919 + sel).slice(pos * combien, pos * combien + combien)
}
const indexJour = (j: string) => Math.round(new Date(j + 'T12:00').getTime() / 86400000)
export const clePeriodeMois = (j: string) => j.slice(0, 7)
export const clePeriodeSaison = (j: string) => `${j.slice(0, 4)}-T${Math.floor((+j.slice(5, 7) - 1) / 3) + 1}`
export const finMois = (j: string) => { const d = new Date(+j.slice(0, 4), +j.slice(5, 7), 0); return `${j.slice(0, 7)}-${String(d.getDate()).padStart(2, '0')}` }
export const finSaison = (j: string) => { const m = Math.floor((+j.slice(5, 7) - 1) / 3) * 3 + 3; return finMois(`${j.slice(0, 4)}-${String(m).padStart(2, '0')}-01`) }

// Depuis le 3 décembre 2026 : 4 missions qui tournent au lieu de 3. Les jours d'avant gardent leur tirage
// d'origine (sinon tes missions cochées dans le passé changeraient, et tes XP avec).
export const DEBUT_4_MISSIONS = '2026-12-03'
export const DEBUT_ROULETTE = '2026-12-09'
export const MISSION_ROULETTE: Mission = { id: 'roulette', titre: 'Tourner la roulette et choisir ta mission', emoji: '🎰', categorie: 'Perso', auto: 'roulette', detail: 'ouvre l\'app pour la lancer' }
const tiresDuJour = (j: string) => tirage([...QUOTIDIEN, ...QUOTIDIEN_PROFIL], indexJour(j), 2, 43)
const POOL_ROULETTE = [...QUOTIDIEN, ...QUOTIDIEN_PROFIL, ...QUOTIDIEN_ROULETTE].filter((m) => !m.auto)
// --- Pouvoirs et talents (achetés ou gagnés dans l'Arsenal, voir lib/arsenal.ts) : ce qu'ils changent aux missions.
// Un pouvoir utilisé = une ligne pv_<jour>_<pouvoir>_<n> ; un talent = une ligne talent_<id> (valeur = rang).
export const idPouvoir = (j: string, p: string, k: number) => `pv_${j}_${p}_${k}`
export const usagesPouvoir = (d: Donnees, j: string, p: string) => d.vie_suivi.filter((s) => s.id.startsWith(`pv_${j}_${p}_`)).length
export const pouvoirActif = (d: Donnees, j: string, p: string) => usagesPouvoir(d, j, p) > 0
/** Rang d'un talent. Avec un jour : 0 avant le jour où tu l'as appris (un talent n'agit jamais sur le passé, sinon l'XP gonflerait d'un coup) */
export const rangTalent = (d: Donnees, t: string, j?: string) => {
  const s = d.vie_suivi.find((x) => x.id === `talent_${t}`)
  return !s || (j && j < s.jour) ? 0 : s.valeur
}
const jourSemaine = (j: string) => new Date(j + 'T12:00').getDay()
/** Pas de perte d'XP ce jour-là (🛡️ bouclier, ou talent Inébranlable le dimanche) */
export const protegeLe = (d: Donnees, j: string) => pouvoirActif(d, j, 'bouclier') || (rangTalent(d, 'roc', j) > 0 && jourSemaine(j) === 0)
/** 3 cartes, ou 4 (🃏 carte bonus, talent Main pleine le week-end, talent Grand joueur tous les jours) */
export const nbCartes = (d: Donnees, j: string) => 3 + (pouvoirActif(d, j, 'carte') || rangTalent(d, 'grandjeu', j) > 0 || (rangTalent(d, 'main', j) > 0 && [0, 6].includes(jourSemaine(j))) ? 1 : 0)
/** Chances (en %) de chaque rareté : Normale, Rare, Épique, Légendaire (talents Œil du joueur et Étoile filante) */
export function chancesRoulette(d?: Donnees, j?: string) {
  const o = d ? rangTalent(d, 'oeil', j) : 0, e = d ? rangTalent(d, 'etoile', j) : 0
  return [40 - 4 * o - 3 * e, 30, 20 + 2 * o, 10 + 2 * o + 3 * e]
}

/** Les cartes de la roulette ce jour-là : la rareté de chaque carte est tirée au sort (mêmes cartes sur tous tes appareils).
 *  Chaque 🔄 relance tire une nouvelle main. Sans tes données (d) : la main de base, à 3 cartes. */
export function optionsRoulette(j: string, d?: Donnees): Mission[] {
  const pris = new Set(tiresDuJour(j).map((m) => m.id))
  const idx = indexJour(j), relances = d ? usagesPouvoir(d, j, 'relance') : 0
  const hasard = aleatoire(idx * 7919 + relances * 104729 + 61)
  const chances = chancesRoulette(d, j), total = chances.reduce((a, b) => a + b, 0)
  return Array.from({ length: d ? nbCartes(d, j) : 3 }, (_, c) => {
    let x = hasard() * total, n = 1
    while (n < 4 && x >= chances[n - 1]) { x -= chances[n - 1]; n++ }
    // Dans sa rareté, chaque carte fait le tour de la liste avant de répéter une mission
    const pool = POOL_ROULETTE.filter((m) => niveauDe(m) === n)
    const l = melanger(pool, Math.floor(idx / pool.length) * 7919 + 61 + n)
    const depart = idx + c * 5 + relances * 3
    const m = Array.from({ length: l.length }, (_, k) => l[(depart + k) % l.length]).find((y) => !pris.has(y.id)) ?? l[depart % l.length]
    pris.add(m.id)
    return { ...m, niveau: n as Niveau }
  })
}
export const idRoulette = (j: string) => `roulette_${j}`
/** La mission choisie à la roulette ce jour-là (null si pas encore tournée). Sa rareté est gardée avec le choix (valeur). */
export function choixRoulette(d: Donnees, j: string): Mission | null {
  const s = d.vie_suivi.find((x) => x.id === idRoulette(j))
  const m = s ? TOUTES_MISSIONS.find((x) => x.id === s.objectif_id) : undefined
  return m ? { ...m, niveau: (s!.valeur >= 1 && s!.valeur <= 4 ? s!.valeur : niveauDe(m)) as Niveau, roulette: true } : null
}
/** Les missions du jour. Sans tes données (d), la mission de la roulette reste « à tourner » */
export const missionsDuJour = (j: string, d?: Donnees): Mission[] =>
  j >= DEBUT_ROULETTE ? [...QUOTIDIEN_FIXE, MISSION_TODO, ...tiresDuJour(j), (d && choixRoulette(d, j)) || MISSION_ROULETTE]
  : [...QUOTIDIEN_FIXE, ...(j >= DEBUT_PROFIL ? tirage([...QUOTIDIEN, ...QUOTIDIEN_PROFIL], indexJour(j), 4, 17)
    : j >= DEBUT_4_MISSIONS ? tirage(QUOTIDIEN, indexJour(j), 4, 13) : tirage(QUOTIDIEN, indexJour(j), 3, 11))]
export const missionsDeLaSemaine = (l: string): MissionHebdo[] =>
  [HEBDO_FIXE[Math.floor(indexJour(l) / 7) % 2], ...(l >= DEBUT_HEBDO_PROFIL
    ? [MISSION_OBJECTIFS, ...tirage(HEBDO_PROFIL, Math.floor(indexJour(l) / 7), 1, 31), ...tirage(HEBDO, Math.floor(indexJour(l) / 7), 1, 37)]
    : tirage(HEBDO, Math.floor(indexJour(l) / 7), 3, 23))]
/** Toutes les missions qui peuvent tomber (pour retrouver une mission par son id) */
export const TOUTES_MISSIONS: Mission[] = [...QUOTIDIEN_FIXE, MISSION_TODO, MISSION_ROULETTE, ...QUOTIDIEN, ...QUOTIDIEN_PROFIL, ...QUOTIDIEN_ROULETTE]
/** Une mission qu'on peut cocher ce jour-là (y compris toutes celles que la roulette peut donner, relances comprises) */
export const missionCochable = (j: string, id: string) => [...missionsDuJour(j), ...(j >= DEBUT_ROULETTE ? POOL_ROULETTE : [])].find((m) => m.id === id && !m.auto)
export const defiDuMois = (j: string): Projet => tirage(MOIS_PROJETS, +j.slice(0, 4) * 12 + +j.slice(5, 7), 1, 37)[0]
export const queteDeSaison = (j: string): Projet => clePeriodeSaison(j) >= DEBUT_SAISON_V2
  ? tirage(SAISON_PROJETS_V2, +j.slice(0, 4) * 4 + Math.floor((+j.slice(5, 7) - 1) / 3), 1, 59)[0]
  : tirage(SAISON_PROJETS, +j.slice(0, 4) * 4 + Math.floor((+j.slice(5, 7) - 1) / 3), 1, 53)[0]

// --- État des missions
export const idJour = (m: string, j: string) => `m_${m}_${j}`
export const idHebdo = (m: string, j: string) => `h_${m}_${j}`
export const idEtape = (cle: string, i: number) => `e_${cle}_${i}`

export function faite(d: Donnees, m: Mission, j: string): boolean | null {
  if (m.auto) return AUTO[m.auto](d, j)
  if (parMontre(d, m, j)) return true                 // validée par ta montre
  const s = d.vie_suivi.find((x) => x.id === idJour(m.id, j))
  return s ? s.valeur > 0 : j === aujourdhui() ? null : false
}
export function compteHebdo(d: Donnees, m: MissionHebdo, l: string) {
  if (m.autoCompte) return m.autoCompte(d, l)
  const coche = d.vie_suivi.filter((s) => s.objectif_id === m.id && s.jour >= l && s.jour < decaler(l, 7)).reduce((t, s) => t + s.valeur, 0)
  // Ce que ta montre a vu compte aussi (sans additionner deux fois : on garde le plus grand)
  return m.montreCompte ? Math.max(coche, m.montreCompte(d, l)) : coche
}
export function etapesFaites(d: Donnees, cle: string, n: number): (string | null)[] {
  return Array.from({ length: n }, (_, i) => { const s = d.vie_suivi.find((x) => x.id === idEtape(cle, i)); return s && s.valeur > 0 ? s.jour : null })
}
export const suivi = (id: string, objectif_id: string, jour: string, valeur: number): SuiviVie => ({ id, objectif_id, jour, valeur, note: null })

// --- Tes propres objectifs (moyen / long terme), rangés dans « vie_objectifs »
export const cleObjectif = (o: ObjectifVie) => `obj_${o.id}`
/** Les étapes d'un objectif perso (JSON : liste de textes, ou ancien format { titre, fait, le }) */
export function etapesDe(o: ObjectifVie): { titre: string; ancienne: string | null }[] {
  try {
    const l = JSON.parse(o.etapes || '[]') as (string | { titre: string; fait?: boolean; le?: string | null })[]
    return l.map((e) => (typeof e === 'string' ? { titre: e, ancienne: null } : { titre: e.titre, ancienne: e.fait ? e.le ?? o.cree_le : null }))
  } catch { return [] }
}
export const objectifsPerso = (d: Donnees) =>
  (d.vie_objectifs ?? []).filter((o) => (o.type === 'moyen' || o.type === 'long') && !o.archive).sort((a, b) => a.ordre - b.ordre || a.cree_le.localeCompare(b.cree_le))
const objectifsPersoTous = (d: Donnees) => (d.vie_objectifs ?? []).filter((o) => o.type === 'moyen' || o.type === 'long')

/** XP de la to-do : 5 par tâche, 6 tâches payées par jour au maximum */
export function xpTaches(lignes: SuiviVie[]) {
  const parJour = new Map<string, number>()
  for (const s of lignes) parJour.set(s.jour, (parJour.get(s.jour) ?? 0) + 1)
  let xp = 0
  for (const n of parJour.values()) xp += Math.min(n, PLAFOND_TACHES) * XP_VIE.tache
  return xp
}
/** Tâches encore payées aujourd'hui (au-delà du plafond, cocher reste utile mais ne rapporte plus d'XP) */
export const tachesPayeesRestantes = (d: Donnees, j: string) =>
  Math.max(0, PLAFOND_TACHES - d.vie_suivi.filter((s) => s.id.startsWith('t_') && s.valeur > 0 && s.jour === j).length)

/**
 * Ce que rapporte un objectif perso : un budget fixe réparti sur ses étapes (jamais plus que le défi du mois par étape),
 * et le bonus de fin entier seulement si l'objectif a vécu assez longtemps (sinon la moitié).
 */
export function xpObjectifPerso(o: ObjectifVie) {
  const long = o.type === 'long'
  const [xpE, xpF] = long ? [XP_VIE.etapeSaison, XP_VIE.saison] : [XP_VIE.etapeMois, XP_VIE.mois]
  const mini = DUREE_MINI[long ? 'long' : 'moyen']
  const n = Math.max(1, etapesDe(o).length)
  const etape = Math.max(5, Math.min(xpE, Math.round(BUDGET_ETAPES[long ? 'long' : 'moyen'] / n / 5) * 5))
  const bonus = (faites: (string | null)[]) => {
    const fin = faites.reduce<string>((m, x) => (x && x > m ? x : m), '')
    const jours = Math.round((new Date(fin + 'T12:00').getTime() - new Date(o.cree_le.slice(0, 10) + 'T12:00').getTime()) / 86400000)
    return jours >= mini ? xpF : Math.round(xpF / 2)
  }
  return { etape, fin: xpF, mini, bonus }
}

/** Étapes faites d'un objectif perso (date, ou null) */
export function etapesFaitesPerso(d: Donnees, o: ObjectifVie) {
  const e = etapesDe(o)
  return etapesFaites(d, cleObjectif(o), e.length).map((x, i) => x ?? e[i].ancienne)
}

/** XP d'une mission réussie (la mission de la roulette vaut selon sa rareté, ⚡ double XP et talent L'élu compris) */
export function xpMission(m: Mission, d?: Donnees, j?: string) {
  if (!m.roulette) return XP_VIE.mission
  let xp = NIVEAUX[niveauDe(m)].xp
  if (d && j) { if (rangTalent(d, 'elu', j)) xp = Math.round(xp * 1.25); if (pouvoirActif(d, j, 'double')) xp *= 2 }
  return xp
}
/** XP perdus si la mission est ratée (🛡️ bouclier et talent Peau dure compris) */
export function rateMission(m: Mission, d?: Donnees, j?: string) {
  const base = m.roulette ? -NIVEAUX[niveauDe(m)].rate : -XP_VIE.rateJour
  if (!d || !j) return base
  if (protegeLe(d, j)) return 0
  const perte = Math.round(base * (1 - 0.15 * rangTalent(d, 'peau', j)))
  return rangTalent(d, 'increvable', j) ? Math.min(perte, 5) : perte
}
/** XP perdus par mission de la semaine ratée (talent Second souffle compris, s'il est appris avant la fin de la semaine) */
const rateHebdo = (d: Donnees, l: string) => Math.round(-XP_VIE.rateHebdo * (1 - 0.25 * rangTalent(d, 'souffle', decaler(l, 6))))
/** 🧊 La série tient ce jour-là malgré une journée ratée (pouvoir Gel) */
export const geleLe = (d: Donnees, j: string) => pouvoirActif(d, j, 'gel')

/** Part des missions du jour faites */

export function scoreJour(d: Donnees, j: string): number {
  const ms = missionsDuJour(j, d)
  return ms.filter((m) => faite(d, m, j)).length / ms.length
}

/**
 * Équilibrage de l'économie (appliqué à tout l'historique, pour remettre les soldes d'aplomb) :
 *  - to-do : 5 XP par tâche, 6 tâches payées par jour au maximum
 *  - objectifs perso : un budget d'XP fixe réparti sur les étapes (le nombre d'étapes ne change pas le total),
 *    et le bonus de fin complet seulement si l'objectif a vécu au moins 7 jours (moyen terme) ou 30 jours (long terme)
 *  - records : un seul record payé par exercice et par jour
 *  - talents : ils agissent à partir du jour où tu les apprends, jamais sur le passé
 */
export const PLAFOND_TACHES = 6
export const BUDGET_ETAPES = { moyen: 120, long: 240 }
export const DUREE_MINI = { moyen: 7, long: 30 }

export const XP_VIE = { tache: 5, mission: 10, journeeParfaite: 25, rateJour: -5, hebdo: 40, semaineParfaite: 100, rateHebdo: -20, etapeMois: 30, mois: 200, etapeSaison: 40, saison: 500 }

/** Tout le bilan "vie" depuis le lancement : points gagnés, perdus, séries… */
export function statsVie(d: Donnees) {
  const auj = aujourdhui()
  let gagne = 0, perdu = 0, faites = 0, ratees = 0, parfaites = 0, serie = 0, meilleure = 0, hebdos = 0, semainesParfaites = 0
  const moisSauves = new Set<string>()
  for (let j = DEBUT; j <= auj; j = decaler(j, 1)) {
    const ms = missionsDuJour(j, d)
    const etats = ms.map((m) => faite(d, m, j))
    const n = etats.filter(Boolean).length
    faites += n; gagne += ms.reduce((t, m, i) => t + (etats[i] ? xpMission(m, d, j) : 0), 0)
    const passe = j < auj
    const manquees = passe ? etats.filter((e) => e === false).length : 0
    ratees += manquees; perdu += passe ? ms.reduce((t, m, i) => t + (etats[i] === false ? rateMission(m, d, j) : 0), 0) : 0
    if (n === ms.length) { parfaites++; gagne += XP_VIE.journeeParfaite; serie++ }
    else if (passe) {
      // 🧊 Gel, ou talent Sang-froid (une journée ratée par mois) : la série tient. Talent Rebond : elle repart à la moitié.
      if (geleLe(d, j)) { /* gelée */ } else if (rangTalent(d, 'gelnat', j) > 0 && serie > 0 && !moisSauves.has(j.slice(0, 7))) moisSauves.add(j.slice(0, 7))
      else serie = rangTalent(d, 'rebond', j) > 0 ? Math.floor(serie / 2) : 0
    }
    meilleure = Math.max(meilleure, serie)
  }
  for (let l = lundi(DEBUT); l <= lundi(auj); l = decaler(l, 7)) {
    const ms = missionsDeLaSemaine(l)
    const ok = ms.filter((m) => compteHebdo(d, m, l) >= m.cible).length
    hebdos += ok; gagne += ok * XP_VIE.hebdo
    if (ok === ms.length) { semainesParfaites++; gagne += XP_VIE.semaineParfaite }
    if (l < lundi(auj)) perdu += (ms.length - ok) * rateHebdo(d, l)
  }
  let etapes = 0, projets = 0
  const vus = new Set<string>()
  for (let j = DEBUT; j <= auj; j = decaler(j, 1)) {
    for (const [cle, p, xpE, xpF] of [
      [`mois_${clePeriodeMois(j)}`, defiDuMois(j), XP_VIE.etapeMois, XP_VIE.mois],
      [`saison_${clePeriodeSaison(j)}`, queteDeSaison(j), XP_VIE.etapeSaison, XP_VIE.saison],
    ] as const) {
      if (vus.has(cle)) continue
      vus.add(cle)
      const f = etapesFaites(d, cle, p.etapes.length).filter(Boolean).length
      etapes += f; gagne += f * xpE
      if (f === p.etapes.length) { projets++; gagne += xpF }
    }
  }
  // Tes propres objectifs (archivés compris : l'XP gagnée ne disparaît pas quand tu ranges un objectif)
  for (const o of objectifsPersoTous(d)) {
    const faites = etapesFaitesPerso(d, o), f = faites.filter(Boolean).length, n = faites.length
    const x = xpObjectifPerso(o)
    etapes += f; gagne += f * x.etape
    if (n && f === n) { projets++; gagne += x.bonus(faites) }
  }
  // To-do : chaque tâche cochée rapporte (rien n'est perdu si elle traîne), avec un plafond par jour
  const lignesTaches = d.vie_suivi.filter((s) => s.id.startsWith('t_') && s.valeur > 0 && s.jour >= DEBUT)
  const taches = lignesTaches.length
  gagne += xpTaches(lignesTaches)
  // Série en cours : on ne la casse pas pour aujourd'hui (la journée n'est pas finie)
  return { gagne, perdu, xp: gagne - perdu, faites, ratees, parfaites, serie, meilleure, hebdos, semainesParfaites, etapes, projets, taches }
}

/** Historique jour par jour depuis le lancement (pour les graphiques) */
export function historiqueJours(d: Donnees) {
  const auj = aujourdhui(), res: { jour: string; score: number; gain: number; perte: number }[] = []
  for (let j = DEBUT; j <= auj; j = decaler(j, 1)) {
    const ms = missionsDuJour(j, d), etats = ms.map((m) => faite(d, m, j))
    const n = etats.filter(Boolean).length
    const perte = j < auj ? ms.reduce((t, m, i) => t + (etats[i] === false ? rateMission(m, d, j) : 0), 0) : 0
    res.push({ jour: j, score: n / ms.length, gain: ms.reduce((t, m, i) => t + (etats[i] ? xpMission(m, d, j) : 0), 0) + (n === ms.length ? XP_VIE.journeeParfaite : 0), perte })
  }
  return res
}

/** XP gagnés et perdus semaine par semaine (missions du jour + de la semaine + étapes) */
export function historiqueSemaines(d: Donnees) {
  const jours = historiqueJours(d), auj = aujourdhui(), res: { jour: string; gain: number; perte: number }[] = []
  for (let l = lundi(DEBUT); l <= lundi(auj); l = decaler(l, 7)) {
    const fin = decaler(l, 7)
    const sem = jours.filter((x) => x.jour >= l && x.jour < fin)
    let gain = sem.reduce((t, x) => t + x.gain, 0), perte = sem.reduce((t, x) => t + x.perte, 0)
    const ms = missionsDeLaSemaine(l), ok = ms.filter((m) => compteHebdo(d, m, l) >= m.cible).length
    gain += ok * XP_VIE.hebdo + (ok === ms.length ? XP_VIE.semaineParfaite : 0)
    if (l < lundi(auj)) perte += (ms.length - ok) * rateHebdo(d, l)
    gain += d.vie_suivi.filter((s) => s.id.startsWith('e_') && s.valeur > 0 && s.jour >= l && s.jour < fin)
      .reduce((t, s) => t + (s.objectif_id.startsWith('saison_') ? XP_VIE.etapeSaison : XP_VIE.etapeMois), 0)
    gain += xpTaches(d.vie_suivi.filter((s) => s.id.startsWith('t_') && s.valeur > 0 && s.jour >= l && s.jour < fin))
    res.push({ jour: l, gain, perte: -perte })
  }
  return res
}

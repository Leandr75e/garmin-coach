/**
 * 📋 Le catalogue des missions : missions du jour (fixes, qui tournent, de la roulette), de la semaine,
 * défis du mois et quêtes de saison, avec ce que ta montre ou tes données valident toutes seules.
 * Le tirage, l'état des missions et l'XP sont dans lib/vie.ts (qui ré-exporte tout ce fichier).
 */
import { aujourdhui, decaler } from './dates.js'
import { PLANNING } from './programme.js'
import type { Donnees } from './types.js'

export const DEBUT = '2026-11-30'   // jour de lancement des missions (rien n'est compté avant)

export const CATEGORIES: Record<string, string> = {
  Santé: '#3ddc97', Sommeil: '#9888f0', Sport: '#5aa9f0', Esprit: '#9888f0', Social: '#e6c178',
  Nutrition: '#f0a35e', Finances: '#3fc9bb', Carrière: '#f0697a', Perso: '#7c828d', Mental: '#7cc4f2',
}

type Test = (d: Donnees, jour: string) => boolean | null
const nuitApres = (d: Donnees, j: string) => d.sommeil.find((s) => s.jour === decaler(j, 1))
const qcmLendemain = (d: Donnees, j: string) => d.journal.find((q) => q.jour === decaler(j, 1))
export const AUTO: Record<string, Test> = {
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
  // Depuis le 12 décembre 2026
  nuit8h: (d, j) => { const n = nuitApres(d, j)?.duree_totale_min; return n == null ? null : n >= 480 },
  coucher23: (d, j) => {
    const h = nuitApres(d, j)?.coucher
    if (!h) return null
    const m = +h.slice(11, 13) * 60 + +h.slice(14, 16)
    return m >= 18 * 60 && m <= 23 * 60 + 30
  },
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
const CARDIO = (t: string) => /running|cycling|biking|swimming|rowing|elliptical|ski|stair/.test(t)
const jourActivite = (d: Donnees, j: string) => (d.activite_jour ?? []).find((x) => x.jour === j)
/** Une perf notée ce jour-là qui égale ou bat la précédente sur le même exercice */
const mieuxQueLaDerniere = (d: Donnees, j: string) => d.progression.filter((p) => p.jour === j).some((p) => {
  const avant = d.progression.filter((x) => x.exercice === p.exercice && x.jour < j).sort((a, b) => a.jour.localeCompare(b.jour)).at(-1)
  return !!avant && p.valeur >= avant.valeur
})
/** Validée toute seule par ta montre (ou ton carnet : source « carnet »), sinon tu peux la cocher à la main */
export const MONTRE: Record<string, { test: (d: Donnees, j: string) => boolean; texte: string; source?: 'carnet' }> = {
  marche: { texte: '8 000 pas ou 25 min de marche', test: (d, j) => ((d.activite_jour ?? []).find((x) => x.jour === j)?.pas ?? 0) >= 8000 || minutesDe(d, j, MARCHE) >= 25 },
  zen: { texte: 'une méditation de 10 min', test: (d, j) => minutesDe(d, j, ZEN) >= 9.5 },
  souplesse: { texte: '10 min de yoga ou d\'étirements', test: (d, j) => minutesDe(d, j, SOUPLESSE) >= 9.5 },
  pas10k: { texte: '10 000 pas', test: (d, j) => (jourActivite(d, j)?.pas ?? 0) >= 10000 },
  intensite: { texte: '30 minutes d\'intensité (une minute intense compte double)', test: (d, j) => { const a = jourActivite(d, j); return (a?.minutes_moderees ?? 0) + 2 * (a?.minutes_intenses ?? 0) >= 30 } },
  cardio: { texte: '20 min de course, vélo, natation ou rameur', test: (d, j) => (d.activites ?? []).filter((a) => a.jour === j && CARDIO(a.type)).reduce((t, a) => t + (a.duree_min ?? 0), 0) >= 19.5 },
  progres: { texte: 'une perf du carnet qui égale ou bat la précédente', source: 'carnet', test: mieuxQueLaDerniere },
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

// --- Plus de variété à partir du 12 décembre 2026 : défis validés par la montre, missions de progression,
// micro-habitudes et défis de tête. Chaque jour tire 1 mission « corps » et 1 mission « tête » (jamais deux du même genre).
// Les jours d'avant gardent leur tirage. « niveau » = leur rareté quand elles tombent à la roulette.
export const DEBUT_VARIETE = '2026-12-12'
export const QUOTIDIEN_V3: Mission[] = [
  // Corps : la montre ou le carnet valident tout seuls
  { id: 'pas10k', titre: '10 000 pas aujourd\'hui', emoji: '👟', categorie: 'Santé', montre: 'pas10k', niveau: 2 },
  { id: 'intensite', titre: '30 minutes d\'intensité', emoji: '❤️‍🔥', categorie: 'Sport', montre: 'intensite', detail: 'les minutes d\'intensité de ta montre', niveau: 2 },
  { id: 'cardio', titre: '20 min de cardio (course, vélo, natation, rameur)', emoji: '🚴', categorie: 'Sport', montre: 'cardio', niveau: 2 },
  { id: 'progres', titre: 'Faire mieux que la dernière fois sur un exercice', emoji: '📈', categorie: 'Sport', montre: 'progres', detail: 'une rép, une seconde ou un kilo de plus', niveau: 2 },
  { id: 'nuit8h', titre: 'Dormir 8 h cette nuit', emoji: '😴', categorie: 'Sommeil', auto: 'nuit8h', detail: 'vérifié demain matin par la montre', niveau: 3 },
  { id: 'coucher23', titre: 'Au lit avant 23h30 ce soir', emoji: '🌛', categorie: 'Sommeil', auto: 'coucher23', detail: 'vérifié demain matin par la montre', niveau: 3 },
  // Corps : micro-habitudes
  { id: 'skill', titre: '10 min de skill work en plus (équilibres, OAH, planche)', emoji: '🤸', categorie: 'Sport', niveau: 2 },
  { id: 'squats', titre: '100 squats répartis dans la journée', emoji: '🦵', categorie: 'Sport', niveau: 2 },
  { id: 'escaliers', titre: 'Que les escaliers aujourd\'hui, jamais l\'ascenseur', emoji: '🪜', categorie: 'Sport', niveau: 1 },
  { id: 'mobilite-matin', titre: '5 min de mobilité au réveil', emoji: '🌅', categorie: 'Sport', niveau: 1 },
  { id: 'verre-reveil', titre: 'Un grand verre d\'eau dès le réveil', emoji: '🥛', categorie: 'Santé', niveau: 1 },
  { id: 'marche-repas', titre: '10 min de marche après un repas', emoji: '🚶‍♂️', categorie: 'Santé', niveau: 1 },
  { id: 'posture', titre: 'Te lever et bouger à chaque heure de travail', emoji: '🧍', categorie: 'Santé', niveau: 1 },
  { id: 'fruits', titre: '2 fruits dans la journée', emoji: '🍎', categorie: 'Nutrition', niveau: 1 },
  { id: 'repas-lent', titre: 'Un repas sans écran, en prenant ton temps', emoji: '🍽️', categorie: 'Nutrition', niveau: 1 },
  // Tête : apprendre, réfléchir, les autres
  { id: 'brainteaser', titre: 'Résoudre un brainteaser d\'entretien quant', emoji: '🧩', categorie: 'Carrière', niveau: 2 },
  { id: 'calcul', titre: '10 min de calcul mental ou de probas', emoji: '🔢', categorie: 'Carrière', niveau: 1 },
  { id: 'mots-anglais', titre: 'Apprendre 10 expressions en anglais, et en placer une', emoji: '🗽', categorie: 'Carrière', niveau: 1 },
  { id: 'feynman', titre: 'Expliquer à voix haute ce que tu as appris aujourd\'hui', emoji: '🎓', categorie: 'Esprit', niveau: 1 },
  { id: 'journal-soir', titre: '3 lignes de journal ce soir : bien, à revoir, demain', emoji: '✍️', categorie: 'Esprit', niveau: 1 },
  { id: 'idee', titre: 'Noter une idée (projet, business, contenu)', emoji: '💡', categorie: 'Perso', niveau: 1 },
  { id: 'repousse', titre: 'Faire en premier la tâche que tu repousses', emoji: '🐸', categorie: 'Perso', niveau: 2 },
  { id: 'depenses', titre: 'Noter toutes tes dépenses du jour', emoji: '🧾', categorie: 'Finances', niveau: 1 },
  { id: 'notifs', titre: '2 h de travail, notifications coupées', emoji: '🔕', categorie: 'Mental', niveau: 2 },
  { id: 'pause-ecran', titre: '15 min de vraie pause sans écran l\'après-midi', emoji: '🍃', categorie: 'Mental', detail: 'idéal les jours de stress', niveau: 1 },
  { id: 'zero-plainte', titre: 'Zéro plainte de toute la journée', emoji: '🤐', categorie: 'Mental', niveau: 3 },
  { id: 'service', titre: 'Rendre un service sans qu\'on te le demande', emoji: '🤲', categorie: 'Social', niveau: 1 },
  { id: 'ecoute', titre: 'Une conversation où tu écoutes plus que tu ne parles', emoji: '👂', categorie: 'Social', niveau: 2 },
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

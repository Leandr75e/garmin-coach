/**
 * La partie "Vie" : habitudes quotidiennes, objectifs de la semaine, projets moyen et long terme.
 * Certaines habitudes se valident toutes seules grâce à la montre et au QCM (règles "auto" ci-dessous).
 */
import { aujourdhui, decaler, lundi } from './dates'
import { PLANNING } from './programme'
import type { Donnees, Etape, ObjectifVie, TypeVie } from './types'

export const CATEGORIES: Record<string, string> = {
  Santé: '#16c784', Sommeil: '#8b7cf6', Sport: '#4ea1ff', Esprit: '#a371f7', Social: '#f5c518',
  Nutrition: '#ff8f5a', Finances: '#2ec4b6', Carrière: '#ff6b6b', Perso: '#8b97a6',
}
export const TYPES: Record<TypeVie, { nom: string; emoji: string }> = {
  habitude: { nom: 'Habitude quotidienne', emoji: '☀️' },
  hebdo: { nom: 'Objectif de la semaine', emoji: '📆' },
  moyen: { nom: 'Projet moyen terme', emoji: '🎯' },
  long: { nom: 'Projet long terme', emoji: '🏔️' },
}

/** Règles de validation automatique (le jour J) */
export const AUTO: Record<string, { nom: string; test: (d: Donnees, jour: string) => boolean | null }> = {
  coucher: { nom: 'couché avant 0h30 (montre)', test: (d, j) => {
    const h = d.sommeil.find((s) => s.jour === j)?.coucher
    if (!h) return null
    const m = +h.slice(11, 13) * 60 + +h.slice(14, 16)
    return m >= 18 * 60 || m <= 30
  } },
  sommeil: { nom: '7h30 de sommeil (montre)', test: (d, j) => {
    const n = d.sommeil.find((s) => s.jour === j)?.duree_totale_min
    return n == null ? null : n >= 450
  } },
  qcm: { nom: 'QCM rempli', test: (d, j) => d.journal.some((q) => q.jour === j) || (j === aujourdhui() ? null : false) },
  plan: { nom: 'séance du plan faite (ou jour de repos)', test: (d, j) => {
    if (!PLANNING.A[new Date(j + 'T12:00').getDay()]) return true
    const fait = d.seances.some((s) => s.jour === j) || d.activites.some((a) => a.jour === j && a.type === 'strength_training')
    return fait || (j === aujourdhui() ? null : false)
  } },
  sobre: { nom: 'pas d\'alcool hier soir (QCM)', test: (d, j) => {
    const q = d.journal.find((x) => x.jour === j)
    return q ? !(q.alcool_verres ?? 0) : null
  } },
  ecran: { nom: 'pas d\'écran au lit (QCM)', test: (d, j) => {
    const q = d.journal.find((x) => x.jour === j)
    return q ? !q.ecran_tard : null
  } },
}

type Modele = Pick<ObjectifVie, 'type' | 'titre' | 'emoji' | 'categorie' | 'cible' | 'auto'> & { etapes?: string[]; mois?: number }
export const SUGGESTIONS: Modele[] = [
  { type: 'habitude', titre: 'Couché avant 0h30', emoji: '🛏️', categorie: 'Sommeil', cible: null, auto: 'coucher' },
  { type: 'habitude', titre: 'Dormir 7h30', emoji: '😴', categorie: 'Sommeil', cible: null, auto: 'sommeil' },
  { type: 'habitude', titre: 'Remplir le QCM', emoji: '📝', categorie: 'Santé', cible: null, auto: 'qcm' },
  { type: 'habitude', titre: 'Suivre le plan d\'entraînement', emoji: '🏋️', categorie: 'Sport', cible: null, auto: 'plan' },
  { type: 'habitude', titre: 'Pas d\'alcool', emoji: '🚱', categorie: 'Santé', cible: null, auto: 'sobre' },
  { type: 'habitude', titre: 'Pas d\'écran au lit', emoji: '📵', categorie: 'Sommeil', cible: null, auto: 'ecran' },
  { type: 'habitude', titre: 'Boire 2 L d\'eau', emoji: '💧', categorie: 'Santé', cible: null, auto: null },
  { type: 'habitude', titre: 'Mobilité poignets 5 min', emoji: '🖐️', categorie: 'Sport', cible: null, auto: null },
  { type: 'habitude', titre: 'Protéines à chaque repas', emoji: '🥩', categorie: 'Nutrition', cible: null, auto: null },
  { type: 'habitude', titre: 'Lire 15 min', emoji: '📖', categorie: 'Esprit', cible: null, auto: null },
  { type: 'habitude', titre: 'Méditer 10 min', emoji: '🧘', categorie: 'Esprit', cible: null, auto: null },
  { type: 'habitude', titre: '3 gratitudes', emoji: '🙏', categorie: 'Esprit', cible: null, auto: null },
  { type: 'hebdo', titre: 'Voir des amis', emoji: '👥', categorie: 'Social', cible: 2, auto: null },
  { type: 'hebdo', titre: 'Cuisiner maison', emoji: '🍳', categorie: 'Nutrition', cible: 4, auto: null },
  { type: 'hebdo', titre: 'Sortie nature', emoji: '🌳', categorie: 'Perso', cible: 1, auto: null },
  { type: 'hebdo', titre: 'Appeler la famille', emoji: '📞', categorie: 'Social', cible: 1, auto: null },
  { type: 'hebdo', titre: 'Session apprentissage', emoji: '🧠', categorie: 'Carrière', cible: 3, auto: null },
  { type: 'moyen', titre: 'Épargne de précaution', emoji: '💰', categorie: 'Finances', cible: null, auto: null, mois: 3,
    etapes: ['Faire le point sur mes dépenses', 'Ouvrir un livret dédié', 'Virement automatique mensuel', 'Atteindre 1 mois de dépenses'] },
  { type: 'moyen', titre: 'Lire 3 livres', emoji: '📚', categorie: 'Esprit', cible: null, auto: null, mois: 3, etapes: ['Livre 1', 'Livre 2', 'Livre 3'] },
  { type: 'long', titre: 'Apprendre une langue (niveau B2)', emoji: '🗣️', categorie: 'Carrière', cible: null, auto: null, mois: 12,
    etapes: ['Choisir la méthode', 'Niveau A2', 'Niveau B1', 'Une conversation de 30 min', 'Niveau B2'] },
  { type: 'long', titre: 'Voyage de rêve', emoji: '🌍', categorie: 'Perso', cible: null, auto: null, mois: 9,
    etapes: ['Choisir la destination', 'Budget et épargne', 'Réserver', 'Partir !'] },
]

export const nouvelId = () => crypto.randomUUID()
export function depuisModele(m: Modele, ordre: number): ObjectifVie {
  return {
    id: nouvelId(), type: m.type, titre: m.titre, emoji: m.emoji, categorie: m.categorie, cible: m.cible, auto: m.auto,
    echeance: m.mois ? decaler(aujourdhui(), Math.round(m.mois * 30.4)) : null,
    etapes: m.etapes ? JSON.stringify(m.etapes.map((titre) => ({ id: nouvelId(), titre, fait: false, le: null }))) : null,
    cree_le: aujourdhui(), archive: 0, ordre,
  }
}

export const actifs = (d: Donnees, type?: TypeVie) => d.vie_objectifs.filter((o) => !o.archive && (!type || o.type === type))
export const etapesDe = (o: ObjectifVie): Etape[] => { try { return JSON.parse(o.etapes || '[]') } catch { return [] } }
export const idSuivi = (objectif: string, jour: string) => `${objectif}_${jour}`

/** Une habitude est-elle faite ce jour-là ? (true / false / null = pas encore connu) */
export function fait(d: Donnees, o: ObjectifVie, jour: string): boolean | null {
  if (o.auto && AUTO[o.auto]) return AUTO[o.auto].test(d, jour)
  const s = d.vie_suivi.find((x) => x.id === idSuivi(o.id, jour))
  return s ? s.valeur > 0 : jour === aujourdhui() ? null : false
}

/** Série en cours : jours d'affilée (aujourd'hui compte s'il est déjà validé) */
export function serie(d: Donnees, o: ObjectifVie): number {
  let n = 0
  let j = fait(d, o, aujourdhui()) ? aujourdhui() : decaler(aujourdhui(), -1)
  while (j >= o.cree_le && fait(d, o, j)) { n++; j = decaler(j, -1) }
  return n
}
export function meilleureSerie(d: Donnees, o: ObjectifVie): number {
  let best = 0, cur = 0
  for (let j = o.cree_le; j <= aujourdhui(); j = decaler(j, 1)) { cur = fait(d, o, j) ? cur + 1 : 0; best = Math.max(best, cur) }
  return best
}

/** Score du jour : part des habitudes faites (null s'il n'y a pas d'habitude ce jour-là) */
export function scoreJour(d: Donnees, jour: string): number | null {
  const h = actifs(d, 'habitude').filter((o) => o.cree_le <= jour)
  if (!h.length) return null
  return h.filter((o) => fait(d, o, jour)).length / h.length
}

export function compteSemaine(d: Donnees, o: ObjectifVie, lundiSemaine = lundi(aujourdhui())) {
  const fin = decaler(lundiSemaine, 7)
  return d.vie_suivi.filter((s) => s.objectif_id === o.id && s.jour >= lundiSemaine && s.jour < fin).reduce((t, s) => t + s.valeur, 0)
}

/** Statistiques "vie" pour les trophées et l'XP */
export function statsVie(d: Donnees) {
  const habitudes = actifs(d, 'habitude')
  const premier = d.vie_objectifs.reduce((m, o) => (o.cree_le < m ? o.cree_le : m), aujourdhui())
  let coches = 0, parfaites = 0
  for (let j = premier; j <= aujourdhui(); j = decaler(j, 1)) {
    const h = habitudes.filter((o) => o.cree_le <= j)
    const n = h.filter((o) => fait(d, o, j)).length
    coches += n
    if (h.length >= 3 && n === h.length) parfaites++
  }
  let hebdosAtteints = 0
  for (const o of actifs(d, 'hebdo')) {
    for (let l = lundi(o.cree_le); l <= lundi(aujourdhui()); l = decaler(l, 7)) if (compteSemaine(d, o, l) >= (o.cible ?? 1)) hebdosAtteints++
  }
  const projets = d.vie_objectifs.filter((o) => o.type === 'moyen' || o.type === 'long')
  const etapesFaites = projets.reduce((t, o) => t + etapesDe(o).filter((e) => e.fait).length, 0)
  const projetsFinis = projets.filter((o) => { const e = etapesDe(o); return e.length > 0 && e.every((x) => x.fait) }).length
  const meilleure = Math.max(0, ...habitudes.map((o) => meilleureSerie(d, o)))
  const xp = coches * 5 + parfaites * 20 + hebdosAtteints * 40 + etapesFaites * 30 + projetsFinis * 300
  return { coches, parfaites, hebdosAtteints, etapesFaites, projetsFinis, meilleure, xp, nbObjectifs: d.vie_objectifs.length }
}

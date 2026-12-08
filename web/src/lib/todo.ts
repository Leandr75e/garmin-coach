/**
 * Ta to-do, reliée à tout le reste :
 *  - une tâche peut viser aujourd'hui, cette semaine, ce mois, ou « un jour »
 *  - elle peut être reliée à un objectif (le tien, le défi du mois, la quête de la saison), voire à une étape précise :
 *    la cocher valide alors l'étape
 *  - cocher une tâche valide la mission du jour « 📋 » et fait avancer la mission de la semaine « 🎯 »
 * Rangement : une tâche = une ligne « vie_objectifs » de type 'tache' (echeance = date visée, auto = le lien),
 * cochée = une ligne « vie_suivi » t_<id> (le jour où tu l'as faite).
 */
import { aujourdhui, decaler, lundi } from './dates.js'
import type { ObjectifRadar } from './caracteristiques.js'
import type { Donnees, ObjectifVie, SuiviVie } from './types.js'
import {
  cleObjectif, clePeriodeMois, clePeriodeSaison, defiDuMois, etapesDe, finMois, finSaison, MOIS_PROJETS, objectifsPerso, queteDeSaison,
  SAISON_PROJETS_V2, type Projet,
} from './vie.js'

export type Horizon = 'jour' | 'semaine' | 'mois' | 'unjour'
export const HORIZONS: { id: Horizon; nom: string }[] = [
  { id: 'jour', nom: 'Aujourd\'hui' }, { id: 'semaine', nom: 'Cette semaine' }, { id: 'mois', nom: 'Ce mois' }, { id: 'unjour', nom: 'Un jour' },
]
export const idTache = (id: string) => `t_${id}`
export const nouvelId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

/** La date visée pour un horizon (null = un jour) */
export function echeancePour(h: Horizon, jour: string): string | null {
  return h === 'jour' ? jour : h === 'semaine' ? decaler(lundi(jour), 6) : h === 'mois' ? finMois(jour) : null
}
export function horizonDe(echeance: string | null, jour: string): Horizon {
  if (!echeance || echeance > finMois(jour) && echeance > decaler(lundi(jour), 6)) return 'unjour'
  if (echeance <= jour) return 'jour'
  return echeance <= decaler(lundi(jour), 6) ? 'semaine' : 'mois'
}

/** Lien d'une tâche : la clé de l'objectif (obj_…, mois_…, saison_…) et éventuellement une étape */
export interface Lien { cle: string; etape: number | null }
export const lienTexte = (l: Lien) => (l.etape == null ? l.cle : `${l.cle}#${l.etape}`)
export function lienDe(o: ObjectifVie): Lien | null {
  if (!o.auto) return null
  const [cle, e] = o.auto.split('#')
  return { cle, etape: e != null ? +e : null }
}

export interface Tache { o: ObjectifVie; fait: string | null; lien: Lien | null; horizon: Horizon; retard: boolean }
export function taches(d: Donnees, jour: string): Tache[] {
  const faits = new Map(d.vie_suivi.filter((s) => s.id.startsWith('t_')).map((s) => [s.objectif_id, s]))
  return (d.vie_objectifs ?? []).filter((o) => o.type === 'tache' && !o.archive).map((o) => {
    const s = faits.get(o.id)
    return { o, fait: s && s.valeur > 0 ? s.jour : null, lien: lienDe(o), horizon: horizonDe(o.echeance, jour), retard: !!o.echeance && o.echeance < jour }
  }).sort((a, b) => (a.o.echeance ?? '9999').localeCompare(b.o.echeance ?? '9999') || a.o.cree_le.localeCompare(b.o.cree_le))
}

/** Ce qu'on coche quand une tâche change d'état (la tâche, et l'étape reliée s'il y en a une) */
export function cocherTache(t: Tache, jour: string, fait: boolean): SuiviVie[] {
  const l: SuiviVie[] = [{ id: idTache(t.o.id), objectif_id: t.o.id, jour, valeur: fait ? 1 : 0, note: t.lien && t.lien.etape == null ? 'objectif' : null }]
  if (t.lien?.etape != null) l.push({ id: `e_${t.lien.cle}_${t.lien.etape}`, objectif_id: t.lien.cle, jour, valeur: fait ? 1 : 0, note: null })
  return l
}

export function nouvelleTache(titre: string, h: Horizon, jour: string, lien: Lien | null, categorie = 'Perso', emoji = '📋'): ObjectifVie {
  return { id: nouvelId(), type: 'tache', titre: titre.trim(), emoji, categorie, cible: null, auto: lien ? lienTexte(lien) : null,
    echeance: echeancePour(h, jour), etapes: null, cree_le: new Date().toISOString(), archive: 0, ordre: 0 }
}

/** Tous les objectifs auxquels relier une tâche : les tiens + le défi du mois + la quête de la saison */
export interface Cible { cle: string; emoji: string; titre: string; type: 'moyen' | 'long'; genere: boolean; etapes: string[]; couleur?: string; o?: ObjectifVie }
export function cibles(d: Donnees, jour: string): Cible[] {
  const mois = defiDuMois(jour), saison = queteDeSaison(jour)
  return [
    { cle: `mois_${clePeriodeMois(jour)}`, emoji: mois.emoji, titre: mois.titre, type: 'moyen', genere: true, etapes: mois.etapes },
    { cle: `saison_${clePeriodeSaison(jour)}`, emoji: saison.emoji, titre: saison.titre, type: 'long', genere: true, etapes: saison.etapes },
    ...objectifsPerso(d).map((o): Cible => ({ cle: cleObjectif(o), emoji: o.emoji, titre: o.titre, type: o.type as 'moyen' | 'long', genere: false, etapes: etapesDe(o).map((e) => e.titre), o })),
  ]
}

// --- Idées d'objectifs (générées) : le catalogue de l'app + des idées taillées pour ton profil
const IDEES_PROFIL: (Projet & { type: 'moyen' | 'long' })[] = [
  { type: 'long', id: 'certif', titre: 'Décrocher une certification', emoji: '🎓', categorie: 'Carrière', etapes: ['Choisir la certification (AMF, TOEIC, cours d\'IA…)', 'S\'inscrire et fixer la date', 'Revoir la moitié du programme', 'Faire un examen blanc', 'Passer l\'examen'] },
  { type: 'long', id: 'quant', titre: 'Coder un projet quant perso', emoji: '📈', categorie: 'Carrière', etapes: ['Choisir une stratégie simple', 'Récupérer et nettoyer les données', 'Coder le backtest', 'Analyser risque et performance', 'Écrire une note d\'une page', 'Le publier sur GitHub'] },
  { type: 'moyen', id: 'anglais-pro', titre: 'Anglais pro : tenir 10 min en réunion', emoji: '🇬🇧', categorie: 'Carrière', etapes: ['Lister 30 expressions de ton métier', 'Pitcher ton parcours en 2 min (enregistré)', 'Résumer un article des marchés à voix haute', 'Une vraie conversation de 10 min'] },
  { type: 'moyen', id: 'ia-outils', titre: 'Maîtriser 3 outils d\'IA pour ton travail', emoji: '🤖', categorie: 'Carrière', etapes: ['Choisir 3 outils', 'Automatiser une tâche répétitive', 'Créer un assistant pour ta veille', 'Montrer le résultat à quelqu\'un'] },
  { type: 'moyen', id: 'investir', titre: 'Mettre en place ton plan d\'investissement', emoji: '💹', categorie: 'Finances', etapes: ['Faire le point sur ton épargne', 'Choisir les enveloppes (PEA, assurance vie…)', 'Définir ta répartition', 'Programmer un versement mensuel'] },
]
export function idees(d: Donnees, jour: string, type: 'moyen' | 'long'): Projet[] {
  const deja = new Set([...objectifsPerso(d).map((o) => o.titre), defiDuMois(jour).titre, queteDeSaison(jour).titre])
  const catalogue = type === 'moyen' ? MOIS_PROJETS : SAISON_PROJETS_V2
  return [...IDEES_PROFIL.filter((p) => p.type === type), ...catalogue].filter((p) => !deja.has(p.titre))
}
export const echeanceType = (type: 'moyen' | 'long', jour: string) => (type === 'moyen' ? finMois(decaler(jour, 25)) : finSaison(decaler(jour, 80)))
/** Un objectif proposé par ton radar (lib/caracteristiques.ts), prêt à être enregistré */
export const objectifDuRadar = (o: ObjectifRadar) => nouvelObjectif('moyen', o.titre, o.emoji, o.categorie, o.etapes, echeanceType('moyen', aujourdhui()))
export function nouvelObjectif(type: 'moyen' | 'long', titre: string, emoji: string, categorie: string, etapes: string[], echeance: string | null): ObjectifVie {
  return { id: nouvelId(), type, titre: titre.trim(), emoji: emoji || '🎯', categorie, cible: null, auto: null, echeance,
    etapes: JSON.stringify(etapes.map((e) => e.trim()).filter(Boolean)), cree_le: new Date().toISOString(), archive: 0, ordre: 0 }
}

// --- Importer une liste (copiée depuis tes notes) : chaque ligne devient une tâche, ou un objectif si l'app reconnaît un projet
export interface Proposition { titre: string; type: 'tache' | 'moyen' | 'long'; horizon: Horizon; echeance?: string; emoji: string; categorie: string; etapes?: string[] }
const MODELES: [RegExp, string][] = [
  [/elo|[ée]checs?\b/i, 'echecs1000'], [/python/i, 'python'], [/website|site (web|perso|internet)/i, 'site'],
  [/manipulation|influence|persuasion/i, 'influence'], [/avenir|orientation|carri[eè]re/i, 'avenir'],
]
const DEVINER: [RegExp, string, string][] = [
  [/cadeau|no[eë]l|anniv/i, '🎁', 'Social'], [/musique|piano|guitare/i, '🎵', 'Esprit'], [/m[ée]dit/i, '🧘', 'Esprit'],
  [/vinted|vendre|leboncoin/i, '🏷️', 'Finances'], [/portefeuille|garch|bourse|invest/i, '💹', 'Finances'], [/bail|papier|dossier|caf\b|imp[oô]t|passeport|passport|aide/i, '📄', 'Perso'],
  [/ramener|rendre|r[ée]cup[ée]rer/i, '🎒', 'Perso'], [/livre|lire|lecture/i, '📖', 'Esprit'], [/python|code|site|quant/i, '💻', 'Carrière'],
]
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
export function analyserListe(texte: string, jour: string): Proposition[] {
  const res: Proposition[] = []
  type Section = 'court' | 'moyen' | 'long'
  let section = 'court' as Section, prefixe = ''
  for (const brute of texte.split(/\r?\n/)) {
    const ligne = brute.replace(/^[\s\-–•*·◦▪]+|\s+$/g, '').replace(/^\[[ x]?\]\s*/i, '')
    if (!ligne || /^to.?do/i.test(ligne)) continue
    const titre = ligne.match(/^(court|moyen|long)\s*terme\s*:?$/i)
    if (titre) { section = titre[1].toLowerCase() as Section; prefixe = ''; continue }
    if (/:$/.test(ligne)) { prefixe = majuscule(ligne.slice(0, -1).trim()); continue }   // « à ramener: » puis les éléments
    const nom = prefixe ? `${prefixe} : ${ligne}` : majuscule(ligne)
    const modele = MODELES.find(([r]) => r.test(ligne))
    const projet = modele && SAISON_PROJETS_V2.find((p) => p.id === modele[1])
    if (projet && !prefixe) {
      res.push({ titre: projet.titre, type: section === 'long' ? 'long' : 'moyen', horizon: 'unjour', emoji: projet.emoji, categorie: projet.categorie, etapes: projet.etapes })
      continue
    }
    const [, emoji, categorie] = DEVINER.find(([r]) => r.test(nom)) ?? [null, '📋', 'Perso']
    const horizon: Horizon = section === 'court' ? 'semaine' : section === 'moyen' ? 'mois' : 'unjour'
    // Noël : à faire avant le 24 décembre
    const echeance = /no[eë]l/i.test(nom) && jour.slice(5, 7) === '12' ? `${jour.slice(0, 4)}-12-24` : undefined
    res.push({ titre: nom, type: 'tache', horizon, echeance, emoji, categorie })
  }
  return res
}
export function creerDepuis(p: Proposition, jour: string): ObjectifVie {
  if (p.type === 'tache') return { ...nouvelleTache(p.titre, p.horizon, jour, null, p.categorie, p.emoji), ...(p.echeance ? { echeance: p.echeance } : {}) }
  return nouvelObjectif(p.type, p.titre, p.emoji, p.categorie, p.etapes ?? [], echeanceType(p.type, jour))
}

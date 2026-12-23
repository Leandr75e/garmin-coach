/**
 * L'Arsenal : ce que ton XP te permet de faire.
 *  - 🪙 Pièces : 1 pour 25 XP gagnés (1 pour 10 avant le 23 décembre 2026), plus celles des coffres. À dépenser en pouvoirs et en style.
 *  - 🎁 Coffres : 3 de bienvenue, puis 1 à chaque niveau gagné (au moins Épique tous les 5 niveaux).
 *  - ⚡ Pouvoirs : relance, carte bonus, double XP, bouclier, gel de série.
 *  - 🌳 Talents : 1 point par niveau, à placer dans 3 branches de 7 talents (Destin, Résilience, Fortune).
 *    Un talent agit à partir du jour où tu l'apprends.
 *  - 🎨 Style : thèmes, cadres de niveau et titres. Certains ne s'achètent pas : ils se débloquent (badges secrets,
 *    niveau, collections). Un thème peut aussi être « éveillé » (effets en plus) contre des pièces.
 *  - 🛍️ Boutique : TES vraies récompenses (un resto, une soirée jeu…), avec le prix que tu choisis.
 * Tout est rangé dans « vie_suivi » (achats, coffres ouverts, pouvoirs utilisés, talents, style porté) :
 * les mêmes données sur tous tes appareils, sans rien créer en base. Ce qui change le calcul des missions
 * (pouvoirs et talents) est appliqué dans lib/vie.ts.
 */
import { aujourdhui, decaler, lundi } from './dates'
import { badges, profil, RARETES, type Rarete } from './gamification'
import { ANCIEN_PIECES_BONUS } from './secrets'
import type { Donnees, ObjectifVie, SuiviVie } from './types'
import { ligneSuivi, parDonnees } from './memo'
import { choixRoulette, faite, historiqueJours, idPouvoir, rangTalent, usagesPouvoir } from './vie'

// --- Hasard reproductible (un coffre donne le même contenu sur tous tes appareils)
function hasard(graine: number) {
  return () => { graine |= 0; graine = (graine + 0x6d2b79f5) | 0; let t = Math.imul(graine ^ (graine >>> 15), 1 | graine)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const hacher = (texte: string) => { let h = 2166136261; for (let i = 0; i < texte.length; i++) h = Math.imul(h ^ texte.charCodeAt(i), 16777619); return h >>> 0 }
function auPoids<T>(r: () => number, liste: [T, number][]): T {
  let x = r() * liste.reduce((t, [, p]) => t + Math.max(0, p), 0)
  for (const [v, p] of liste) { x -= Math.max(0, p); if (x < 0) return v }
  return liste[liste.length - 1][0]
}
const somme = (l: number[]) => l.reduce((a, b) => a + b, 0)

// ---------------------------------------------------------------- ⚡ Pouvoirs
export type IdPouvoir = 'relance' | 'carte' | 'double' | 'bouclier' | 'gel'
export interface Pouvoir { id: IdPouvoir; emoji: string; nom: string; desc: string; prix: number; quand: 'roulette' | 'jour'; couleur: string }
export const POUVOIRS: Pouvoir[] = [
  { id: 'relance', emoji: '🔄', nom: 'Relance', desc: 'De nouvelles cartes à la roulette du matin.', prix: 40, quand: 'roulette', couleur: '#5aa9f0' },
  { id: 'carte', emoji: '🃏', nom: 'Carte bonus', desc: 'Une 4e carte à la roulette du jour.', prix: 35, quand: 'roulette', couleur: '#3fc9bb' },
  { id: 'double', emoji: '⚡', nom: 'Double XP', desc: 'La mission de la roulette rapporte le double aujourd\'hui.', prix: 50, quand: 'jour', couleur: '#e6c178' },
  { id: 'bouclier', emoji: '🛡️', nom: 'Bouclier', desc: 'Aucune perte d\'XP pour les missions du jour ratées.', prix: 60, quand: 'jour', couleur: '#9888f0' },
  { id: 'gel', emoji: '🧊', nom: 'Gel de série', desc: 'Ta série de journées parfaites ne casse pas aujourd\'hui.', prix: 45, quand: 'jour', couleur: '#7cc4f2' },
]
export const pouvoir = (id: IdPouvoir) => POUVOIRS.find((p) => p.id === id)!

// ---------------------------------------------------------------- 🌳 Talents
export interface Talent { id: string; emoji: string; nom: string; max: number; requis: number; effet: (rang: number) => string }
export interface Branche { id: string; nom: string; emoji: string; couleur: string; talents: Talent[] }
/** Dans une branche, chaque talent demande le précédent et un minimum de points déjà placés dans la branche */
export const BRANCHES: Branche[] = [
  { id: 'destin', nom: 'Destin', emoji: '🎰', couleur: '#9888f0', talents: [
    { id: 'oeil', emoji: '👁️', nom: 'Œil du joueur', max: 3, requis: 0, effet: (r) => `+${2 * r} % de cartes Épiques et +${2 * r} % de Légendaires à la roulette` },
    { id: 'seconde', emoji: '🔁', nom: 'Seconde chance', max: 1, requis: 2, effet: () => 'Une relance gratuite chaque semaine' },
    { id: 'main', emoji: '🃏', nom: 'Main pleine', max: 1, requis: 3, effet: () => '4 cartes à la roulette le samedi et le dimanche' },
    { id: 'elu', emoji: '👑', nom: 'L\'élu', max: 1, requis: 5, effet: () => '+25 % d\'XP sur la mission de la roulette' },
    { id: 'etoile', emoji: '🌠', nom: 'Étoile filante', max: 2, requis: 6, effet: (r) => `+${3 * r} % de cartes Légendaires à la roulette` },
    { id: 'jackpot', emoji: '💰', nom: 'Jackpot', max: 1, requis: 8, effet: () => '+10 🪙 pour chaque mission Légendaire réussie' },
    { id: 'grandjeu', emoji: '🎴', nom: 'Grand joueur', max: 1, requis: 9, effet: () => '4 cartes à la roulette, tous les jours' },
  ] },
  { id: 'resilience', nom: 'Résilience', emoji: '🛡️', couleur: '#3ddc97', talents: [
    { id: 'peau', emoji: '🪨', nom: 'Peau dure', max: 3, requis: 0, effet: (r) => `−${15 * r} % d'XP perdus par mission du jour ratée` },
    { id: 'souffle', emoji: '🌬️', nom: 'Second souffle', max: 2, requis: 2, effet: (r) => `−${25 * r} % d'XP perdus par mission de la semaine ratée` },
    { id: 'gelnat', emoji: '❄️', nom: 'Sang-froid', max: 1, requis: 3, effet: () => 'Ta série résiste à une journée ratée par mois' },
    { id: 'roc', emoji: '⛰️', nom: 'Inébranlable', max: 1, requis: 5, effet: () => 'Le dimanche, aucune mission ratée ne coûte d\'XP' },
    { id: 'rebond', emoji: '🔄', nom: 'Rebond', max: 1, requis: 7, effet: () => 'Une série cassée repart à la moitié au lieu de zéro' },
    { id: 'prevoyance', emoji: '🧰', nom: 'Prévoyance', max: 1, requis: 8, effet: () => 'Bouclier et Gel de série à moitié prix' },
    { id: 'increvable', emoji: '♾️', nom: 'Increvable', max: 1, requis: 9, effet: () => 'Une mission du jour ratée ne coûte jamais plus de 5 XP' },
  ] },
  { id: 'fortune', nom: 'Fortune', emoji: '🍀', couleur: '#e6c178', talents: [
    { id: 'bourse', emoji: '💰', nom: 'Bourse pleine', max: 3, requis: 0, effet: (r) => `+${10 * r} % de pièces dans les coffres` },
    { id: 'marchand', emoji: '🏷️', nom: 'Marchand', max: 2, requis: 2, effet: (r) => `−${10 * r} % sur tous les prix` },
    { id: 'chance', emoji: '🔮', nom: 'Flair', max: 2, requis: 3, effet: (r) => `Coffres plus rares : ${r === 1 ? 'un peu' : 'beaucoup'} plus d'Épiques et de Légendaires` },
    { id: 'tresor', emoji: '💎', nom: 'Trésor', max: 1, requis: 5, effet: () => 'Un coffre bonus tous les 2 niveaux' },
    { id: 'interets', emoji: '📈', nom: 'Intérêts', max: 2, requis: 8, effet: (r) => `+${r} 🪙 par journée parfaite` },
    { id: 'mecene', emoji: '🎨', nom: 'Mécène', max: 1, requis: 10, effet: () => '−30 % sur le style' },
    { id: 'magnat', emoji: '🏦', nom: 'Magnat', max: 1, requis: 11, effet: () => 'Chaque coffre ouvert contient un pouvoir de plus' },
  ] },
]
export const PRIX_REINITIALISER = 100

// ---------------------------------------------------------------- 🎨 Style
export type Emplacement = 'theme' | 'cadre' | 'titre'
/** Le nom court d'un thème (« theme-braise » → « braise »), utilisé par le CSS : [data-theme="braise"] */
export const nomTheme = (c: Cosmetique) => c.id.replace(/^theme-/, '')

export interface Cosmetique {
  id: string; slot: Emplacement; nom: string; rarete: Rarete
  prix: number | null                       // 0 = offert, null = seulement dans les coffres
  halos?: [string, string]                  // thème : les deux aurores du fond
  accent?: [string, string]                 // thème : la couleur d'action de toute l'app (boutons, sélection, onglet actif)
  couronne?: [string, string, string]       // thème et cadre : la couronne lumineuse
  couleur?: string                          // cadre : l'anneau de niveau
  anime?: boolean                           // les couleurs tournent
  effet?: string                            // thème animé : l'effet sous le doigt (vendu en boutique seulement)
  desc?: string                             // ce que ses animations ont de spécial
  deblocage?: { type: 'badge' | 'niveau' | 'collection'; niveau?: number; texte: string }   // ne s'achète pas : se débloque
}
export const COSMETIQUES: Cosmetique[] = [
  // Thèmes : l'ambiance de toute l'app
  { id: 'theme-aurore', slot: 'theme', nom: 'Aurore', rarete: 'commun', prix: 0 },
  { id: 'theme-braise', slot: 'theme', nom: 'Braise', rarete: 'rare', prix: 150, halos: ['#7a2414', '#8a440e'], accent: ['#f0a35e', '#f0697a'], couronne: ['#f0697a', '#f0a35e', '#e6c178'] },
  { id: 'theme-ocean', slot: 'theme', nom: 'Océan', rarete: 'rare', prix: 150, halos: ['#0d4a80', '#0c6b6b'], accent: ['#5aa9f0', '#3fc9bb'], couronne: ['#5aa9f0', '#3fc9bb', '#9888f0'] },
  { id: 'theme-foret', slot: 'theme', nom: 'Forêt', rarete: 'rare', prix: 150, halos: ['#0c5c45', '#2a6b1f'], accent: ['#8fdc6a', '#3ddc97'], couronne: ['#3ddc97', '#3fc9bb', '#e6c178'] },
  { id: 'theme-sakura', slot: 'theme', nom: 'Sakura', rarete: 'epique', prix: 300, halos: ['#7a1f55', '#55307a'], accent: ['#ff9ecf', '#c58cf0'], couronne: ['#ff9ecf', '#ff7ad9', '#9888f0'] },
  { id: 'theme-minuit', slot: 'theme', nom: 'Minuit', rarete: 'epique', prix: 300, halos: ['#261c6e', '#0f2a5e'], accent: ['#9888f0', '#5aa9f0'], couronne: ['#9888f0', '#5aa9f0', '#7cc4f2'] },
  { id: 'theme-solaire', slot: 'theme', nom: 'Solaire', rarete: 'legendaire', prix: null, halos: ['#7a560e', '#7a320e'], accent: ['#ffd86b', '#f0a35e'], couronne: ['#ffd86b', '#e6c178', '#f0a35e'] },
  { id: 'theme-prisme', slot: 'theme', nom: 'Prisme', rarete: 'mythique', prix: null, halos: ['#6b1d55', '#1d4a7a'], accent: ['#ff7ad9', '#5aa9f0'], couronne: ['#ff4d6d', '#ff7ad9', '#5aa9f0'], anime: true },
  // Thèmes à débloquer (ni boutique, ni coffres)
  { id: 'theme-aube', slot: 'theme', nom: 'Aube', rarete: 'rare', prix: null, halos: ['#7a3a3a', '#4a2f7a'], accent: ['#ffb38a', '#c9a0ff'], couronne: ['#ffb38a', '#ff8fa3', '#c9a0ff'], deblocage: { type: 'badge', texte: 'Badge secret' } },
  { id: 'theme-givre', slot: 'theme', nom: 'Givre', rarete: 'epique', prix: null, halos: ['#123a5a', '#1f4f6b'], accent: ['#bfe9ff', '#7cc4f2'], couronne: ['#ffffff', '#bfe9ff', '#7cc4f2'], deblocage: { type: 'niveau', niveau: 10, texte: 'Niveau 10' } },
  { id: 'theme-abysse', slot: 'theme', nom: 'Abysse', rarete: 'epique', prix: null, halos: ['#04304a', '#06283f'], accent: ['#2ff5d0', '#3f8cff'], couronne: ['#2ff5d0', '#3f8cff', '#7cc4f2'], deblocage: { type: 'collection', texte: 'Une collection complète' } },
  { id: 'theme-neon', slot: 'theme', nom: 'Néon', rarete: 'legendaire', prix: null, halos: ['#5a0a5e', '#0a3f5e'], accent: ['#ff3df2', '#33e1ff'], couronne: ['#ff3df2', '#33e1ff', '#ff3df2'], deblocage: { type: 'badge', texte: 'Badge secret' } },
  { id: 'theme-eclipse', slot: 'theme', nom: 'Éclipse', rarete: 'mythique', prix: null, halos: ['#3a2a0a', '#1a1030'], accent: ['#ffe9b0', '#ff8a3d'], couronne: ['#fff3c4', '#ffb36b', '#ff8a3d'], deblocage: { type: 'badge', texte: 'Badge secret' } },
  // Thèmes animés : décor en mouvement et effet sous le doigt (seulement en boutique, jamais dans les coffres). CSS : themes-animes.css
  { id: 'theme-boreal', slot: 'theme', nom: 'Boréal', rarete: 'epique', prix: 500, halos: ['#0b5a45', '#33206e'], accent: ['#5dffb7', '#a98bff'], couronne: ['#5dffb7', '#4de1ff', '#a98bff'], effet: 'boreal',
    desc: 'Des rideaux d\'aurore boréale dansent au-dessus des montagnes. Voiles de lumière sous ton doigt.' },
  { id: 'theme-code', slot: 'theme', nom: 'Code', rarete: 'epique', prix: 500, halos: ['#06381c', '#0b2a12'], accent: ['#39ff88', '#b6ff5c'], couronne: ['#39ff88', '#b6ff5c', '#1fae5a'], effet: 'code',
    desc: 'Une pluie de caractères, un écran cathodique, un curseur qui clignote. Chaque appui fait tomber du code.' },
  { id: 'theme-arcade', slot: 'theme', nom: 'Arcade', rarete: 'epique', prix: 500, halos: ['#33206e', '#5a1240'], accent: ['#ffe14d', '#ff5d8f'], couronne: ['#ffe14d', '#ff5d8f', '#4de1ff'], effet: 'arcade',
    desc: 'Gros pixels, ombres franches et envahisseurs en patrouille. Explosion de pixels à chaque appui.' },
  { id: 'theme-orage', slot: 'theme', nom: 'Orage', rarete: 'legendaire', prix: 1000, halos: ['#1c2a66', '#3a2470'], accent: ['#9dc0ff', '#b79bff'], couronne: ['#cfe0ff', '#7ea8ff', '#b79bff'], effet: 'orage',
    desc: 'Pluie battante, nuages qui roulent, éclairs qui illuminent l\'écran. Des arcs électriques sous ton doigt.' },
  { id: 'theme-magma', slot: 'theme', nom: 'Magma', rarete: 'legendaire', prix: 1000, halos: ['#7a1a08', '#5a0a0a'], accent: ['#ff7a2f', '#ff3d2e'], couronne: ['#ffd08a', '#ff7a2f', '#ff3d2e'], effet: 'magma',
    desc: 'La roche se fissure et la lave respire dessous. Des braises s\'envolent à chaque appui.' },
  { id: 'theme-cosmos', slot: 'theme', nom: 'Cosmos', rarete: 'legendaire', prix: 1000, halos: ['#4a1a7a', '#7a1f5a'], accent: ['#d49bff', '#ff8ac2'], couronne: ['#d49bff', '#7fb0ff', '#ff8ac2'], effet: 'cosmos',
    desc: 'Une galaxie qui tourne, une planète à anneau, des étoiles filantes. Des étoiles sous ton doigt.' },
  { id: 'theme-royal', slot: 'theme', nom: 'Royal', rarete: 'mythique', prix: 2000, halos: ['#5a4312', '#2a1f0a'], accent: ['#f0c86e', '#c9962f'], couronne: ['#ffe9b0', '#f0c86e', '#a8741a'], effet: 'royal',
    desc: 'Marbre noir veiné d\'or, reflets qui glissent, cartes serties. Une pluie de feuilles d\'or à chaque appui.' },
  // Cadres : l'anneau de ta carte de niveau
  { id: 'cadre-or', slot: 'cadre', nom: 'Or', rarete: 'commun', prix: 0, couleur: '#e6c178' },
  { id: 'cadre-argent', slot: 'cadre', nom: 'Argent', rarete: 'commun', prix: 80, couleur: '#d5dae2', couronne: ['#ffffff', '#aeb4bd', '#7c828d'] },
  { id: 'cadre-jade', slot: 'cadre', nom: 'Jade', rarete: 'rare', prix: 150, couleur: '#3ddc97', couronne: ['#3ddc97', '#3fc9bb', '#e6c178'] },
  { id: 'cadre-saphir', slot: 'cadre', nom: 'Saphir', rarete: 'rare', prix: 150, couleur: '#5aa9f0', couronne: ['#5aa9f0', '#7cc4f2', '#9888f0'] },
  { id: 'cadre-amethyste', slot: 'cadre', nom: 'Améthyste', rarete: 'epique', prix: 300, couleur: '#b07cf0', couronne: ['#b07cf0', '#ff7ad9', '#5aa9f0'] },
  { id: 'cadre-rubis', slot: 'cadre', nom: 'Rubis', rarete: 'epique', prix: 300, couleur: '#f0697a', couronne: ['#f0697a', '#ff4d6d', '#f0a35e'] },
  { id: 'cadre-flamme', slot: 'cadre', nom: 'Flamme', rarete: 'legendaire', prix: null, couleur: '#ff9a3d', couronne: ['#ff5e3a', '#ffb36b', '#ffd86b'] },
  { id: 'cadre-prisme', slot: 'cadre', nom: 'Prisme', rarete: 'mythique', prix: null, couleur: '#ff7ad9', couronne: ['#ff4d6d', '#ff7ad9', '#5aa9f0'], anime: true },
  { id: 'cadre-obsidienne', slot: 'cadre', nom: 'Obsidienne', rarete: 'rare', prix: null, couleur: '#8a7fa8', couronne: ['#2a2238', '#8a7fa8', '#4a3f6b'], deblocage: { type: 'badge', texte: 'Badge secret' } },
  { id: 'cadre-trefle', slot: 'cadre', nom: 'Trèfle', rarete: 'epique', prix: null, couleur: '#5fdc6a', couronne: ['#5fdc6a', '#b8eb8f', '#e6c178'], deblocage: { type: 'badge', texte: 'Badge secret' } },
  { id: 'cadre-givre', slot: 'cadre', nom: 'Givre', rarete: 'epique', prix: null, couleur: '#bfe9ff', couronne: ['#ffffff', '#bfe9ff', '#7cc4f2'], deblocage: { type: 'niveau', niveau: 15, texte: 'Niveau 15' } },
  { id: 'cadre-neant', slot: 'cadre', nom: 'Néant', rarete: 'legendaire', prix: null, couleur: '#c9b8ff', couronne: ['#000000', '#6a4cc4', '#c9b8ff'], deblocage: { type: 'badge', texte: 'Badge secret' } },
  { id: 'cadre-galaxie', slot: 'cadre', nom: 'Galaxie', rarete: 'mythique', prix: null, couleur: '#b48cff', couronne: ['#5aa9f0', '#b48cff', '#ff7ad9'], anime: true, deblocage: { type: 'niveau', niveau: 25, texte: 'Niveau 25' } },
  // Titres : affichés sur ta carte de niveau
  { id: 'titre-niveau', slot: 'titre', nom: 'Titre de ton niveau', rarete: 'commun', prix: 0 },
  { id: 'titre-leve-tot', slot: 'titre', nom: 'Lève-tôt', rarete: 'commun', prix: 80 },
  { id: 'titre-grinder', slot: 'titre', nom: 'Grinder', rarete: 'commun', prix: 80 },
  { id: 'titre-esprit-libre', slot: 'titre', nom: 'Esprit libre', rarete: 'commun', prix: 80 },
  { id: 'titre-stratege', slot: 'titre', nom: 'Stratège', rarete: 'rare', prix: 150 },
  { id: 'titre-main-de-fer', slot: 'titre', nom: 'Main de fer', rarete: 'rare', prix: 150 },
  { id: 'titre-flambeur', slot: 'titre', nom: 'Flambeur de roulette', rarete: 'rare', prix: 150 },
  { id: 'titre-quant', slot: 'titre', nom: 'Le Quant', rarete: 'epique', prix: 300 },
  { id: 'titre-moine', slot: 'titre', nom: 'Moine shaolin', rarete: 'epique', prix: 300 },
  { id: 'titre-funambule', slot: 'titre', nom: 'Funambule', rarete: 'epique', prix: 300 },
  { id: 'titre-destin', slot: 'titre', nom: 'Défieur du destin', rarete: 'legendaire', prix: null },
  { id: 'titre-roi', slot: 'titre', nom: 'Roi de la roulette', rarete: 'legendaire', prix: null },
  { id: 'titre-mythe', slot: 'titre', nom: 'Le Mythe', rarete: 'mythique', prix: null },
  { id: 'titre-gravite', slot: 'titre', nom: 'Au-delà de la gravité', rarete: 'mythique', prix: null },
  { id: 'titre-veteran', slot: 'titre', nom: 'Vétéran', rarete: 'rare', prix: null, deblocage: { type: 'niveau', niveau: 20, texte: 'Niveau 20' } },
  { id: 'titre-collectionneur', slot: 'titre', nom: 'Collectionneur', rarete: 'rare', prix: null, deblocage: { type: 'collection', texte: 'Une collection complète' } },
  { id: 'titre-loup-garou', slot: 'titre', nom: 'Loup-garou', rarete: 'rare', prix: null, deblocage: { type: 'badge', texte: 'Badge secret' } },
  { id: 'titre-irrationnel', slot: 'titre', nom: 'Irrationnel', rarete: 'epique', prix: null, deblocage: { type: 'badge', texte: 'Badge secret' } },
  { id: 'titre-sans-repos', slot: 'titre', nom: 'Sans repos', rarete: 'epique', prix: null, deblocage: { type: 'badge', texte: 'Badge secret' } },
  { id: 'titre-bonne-etoile', slot: 'titre', nom: 'Né sous une bonne étoile', rarete: 'epique', prix: null, deblocage: { type: 'badge', texte: 'Badge secret' } },
  { id: 'titre-grand-maitre', slot: 'titre', nom: 'Grand maître', rarete: 'legendaire', prix: null, deblocage: { type: 'badge', texte: 'Badge secret' } },
]
export const cosmetique = (id: string) => COSMETIQUES.find((c) => c.id === id)
const DEFAUT: Record<Emplacement, string> = { theme: 'theme-aurore', cadre: 'cadre-or', titre: 'titre-niveau' }

// ---------------------------------------------------------------- 🎁 Coffres
export type RareteCoffre = Exclude<Rarete, 'fer'>
export const RARETES_COFFRE: RareteCoffre[] = ['commun', 'rare', 'epique', 'legendaire', 'mythique']
const ordre = (r: Rarete) => RARETES_COFFRE.indexOf(r as RareteCoffre)
export interface Contenu { r: RareteCoffre; pieces: number; pouvoirs: Partial<Record<IdPouvoir, number>>; cosmetique?: string; talents?: number }
export interface Coffre { id: string; source: string; rarete?: RareteCoffre; min?: RareteCoffre; contenu: Contenu | null }
const PIECES: Record<RareteCoffre, number> = { commun: 10, rare: 25, epique: 45, legendaire: 80, mythique: 140 }
const NB_POUVOIRS: Record<RareteCoffre, number> = { commun: 1, rare: 1, epique: 2, legendaire: 3, mythique: 4 }
const CHANCE_STYLE: Record<RareteCoffre, number> = { commun: 0, rare: 0.15, epique: 0.4, legendaire: 0.8, mythique: 1 }
const POIDS_POUVOIRS: [IdPouvoir, number][] = [['relance', 30], ['carte', 20], ['double', 20], ['gel', 15], ['bouclier', 15]]
/** Une pièce tous les 25 XP : environ 6 par bonne journée */
export const XP_PAR_PIECE = 25
export const PIECES_PAR_JOUR = 6
export const ID_REGLE = 'pieces_regle'      // les pièces gagnées à l'ancien tarif, gardées telles quelles
export const ID_DEPART = 'coffres_depart'   // ton niveau le jour où l'Arsenal est arrivé (les coffres de niveau comptent à partir de là)

function lireContenu(note: string | null): Contenu | null {
  try { const c = JSON.parse(note ?? '') as Contenu; return c && c.r ? c : null } catch { return null }
}

// ---------------------------------------------------------------- L'état complet
/** Les styles débloqués (bonus de badges, niveau, collections). Gardé en mémoire pour ces données : le niveau coûte cher à calculer. */
export const cosmetiquesDebloques = parDonnees(function cosmetiquesDebloques(d: Donnees) {
  const p = profil(d)
  const parBadge = new Set(badges(d).filter((b) => b.ok && b.bonus?.style).map((b) => b.bonus!.style!))
  const res = new Set(COSMETIQUES.filter((c) => c.deblocage && (
    c.deblocage.type === 'niveau' ? p.niveau >= (c.deblocage.niveau ?? 99)
      : c.deblocage.type === 'collection' ? p.xpCollections > 0
      : parBadge.has(c.id))).map((c) => c.id))
  return res
})

/** Ce que tu as en style (offert, débloqué, gagné dans un coffre ou acheté), ce que tu portes, et les thèmes éveillés */
export const style = parDonnees(function style(d: Donnees) {
  const possedes = new Set([...COSMETIQUES.filter((c) => c.prix === 0).map((c) => c.id), ...cosmetiquesDebloques(d)])
  const eveilles = new Set<string>()
  for (const s of d.vie_suivi) {
    if (s.id.startsWith('coffre_')) { const c = lireContenu(s.note)?.cosmetique; if (c) possedes.add(c) }
    else if (s.id.startsWith('achat_') && s.objectif_id.startsWith('co:')) possedes.add(s.objectif_id.slice(3))
    else if (s.id.startsWith('achat_') && s.objectif_id.startsWith('ev:')) eveilles.add(s.objectif_id.slice(3))
  }
  const porte = (slot: Emplacement) => {
    const id = ligneSuivi(d, `equipe_${slot}`)?.objectif_id
    return cosmetique(id && possedes.has(id) ? id : DEFAUT[slot])!
  }
  const theme = porte('theme')
  return { possedes, eveilles, theme, cadre: porte('cadre'), titre: porte('titre'), eveil: eveilles.has(theme.id) }
})
export type EtatStyle = ReturnType<typeof style>

export const arsenal = parDonnees(function arsenal(d: Donnees) {
  const p = profil(d)
  const lignes = d.vie_suivi
  const ouverts = new Map<string, Contenu>()
  for (const s of lignes) if (s.id.startsWith('coffre_')) { const c = lireContenu(s.note); if (c) ouverts.set(s.id, c) }
  const contenus = [...ouverts.values()]
  const achats = lignes.filter((s) => s.id.startsWith('achat_'))

  // 🎁 Coffres : 3 de bienvenue, puis 1 par niveau gagné depuis l'arrivée de l'Arsenal (+ Trésor)
  const ligneDepart = lignes.find((s) => s.id === ID_DEPART)
  const depart = ligneDepart?.valeur ?? p.niveau
  const liste: Omit<Coffre, 'contenu'>[] = [
    { id: 'coffre_b1', source: 'Bienvenue', rarete: 'rare' },
    { id: 'coffre_b2', source: 'Bienvenue', rarete: 'epique' },
    { id: 'coffre_b3', source: 'Bienvenue', rarete: 'legendaire' },
  ]
  for (let n = depart + 1; n <= p.niveau; n++) {
    liste.push({ id: `coffre_n${n}`, source: `Niveau ${n}`, min: n % 10 === 0 ? 'legendaire' : n % 5 === 0 ? 'epique' : undefined })
    if (rangTalent(d, 'tresor') && (n - depart) % 2 === 0) liste.push({ id: `coffre_t${n}`, source: `Trésor · niveau ${n}` })
  }
  const coffres: Coffre[] = liste.map((c) => ({ ...c, contenu: ouverts.get(c.id) ?? null }))

  // 🪙 Pièces : 1 pour 25 XP, + coffres, + talents Jackpot et Intérêts (depuis le jour appris), − achats
  const gagnees = Math.floor(Math.max(0, p.xp) / XP_PAR_PIECE)
  const appris = (t: string) => lignes.find((s) => s.id === `talent_${t}` && s.valeur > 0)?.jour ?? null
  let bonusTalents = 0
  const dj = appris('jackpot')
  if (dj) bonusTalents += 10 * lignes.filter((s) => s.id.startsWith('roulette_') && s.valeur === 4 && s.jour >= dj)
    .filter((s) => { const m = choixRoulette(d, s.jour); return !!m && faite(d, m, s.jour) === true }).length
  const di = appris('interets')
  if (di) bonusTalents += rangTalent(d, 'interets') * historiqueJours(d).filter((x) => x.jour >= di && x.score === 1).length
  // + les pièces en bonus des badges obtenus (secrets, Légendaires, Mythiques) ; − tous les achats (pouvoirs, style, éveils, récompenses)
  const primes = badges(d).filter((b) => b.ok && b.bonus?.pieces)
  const piecesBadges = somme(primes.map((b) => b.bonus!.pieces!))
  // Ce que tu avais gagné à l'ancien tarif reste à toi : la différence est notée une seule fois, le jour du changement
  const ligneRegle = lignes.find((s) => s.id === ID_REGLE)
  const report = ligneRegle?.valeur ?? Math.floor(Math.max(0, p.xp) / 10) - gagnees + bonusTalents
    + somme(primes.map((b) => ANCIEN_PIECES_BONUS[b.rarete])) - piecesBadges
  const pieces = gagnees + bonusTalents + piecesBadges + report + somme(contenus.map((c) => c.pieces)) - somme(achats.map((a) => a.valeur))

  // ⚡ Pouvoirs : gagnés + achetés − utilisés (les relances gratuites ne comptent pas)
  const stock = Object.fromEntries(POUVOIRS.map((pv) => {
    const gagnes = somme(contenus.map((c) => c.pouvoirs?.[pv.id] ?? 0))
    const achetes = achats.filter((a) => a.objectif_id === `pv:${pv.id}`).length
    const utilises = lignes.filter((s) => s.id.startsWith('pv_') && s.objectif_id === `pv:${pv.id}` && s.note !== 'gratuit').length
    return [pv.id, Math.max(0, gagnes + achetes - utilises)]
  })) as Record<IdPouvoir, number>

  // 🌳 Talents : 1 point par niveau (+ coffres Légendaires et Mythiques)
  const rangs = Object.fromEntries(BRANCHES.flatMap((b) => b.talents.map((t) => [t.id, rangTalent(d, t.id)]))) as Record<string, number>
  const pointsGagnes = p.niveau - 1 + somme(contenus.map((c) => c.talents ?? 0))
  const points = Math.max(0, pointsGagnes - somme(Object.values(rangs)))

  return { niveau: p.niveau, xp: p.xp, depart, departConnu: !!ligneDepart, regleConnue: !!ligneRegle, report, pieces, gagnees, piecesBadges, coffres, aOuvrir: coffres.filter((c) => !c.contenu),
    stock, rangs, points, pointsGagnes, bonusTalents, style: style(d) }
})
export type EtatArsenal = ReturnType<typeof arsenal>

// ---------------------------------------------------------------- Prix et règles
const remise = (d: Donnees) => 1 - 0.1 * rangTalent(d, 'marchand')
const arrondir5 = (x: number) => Math.max(5, Math.round(x / 5) * 5)
/** Le prix d'un pouvoir monte de 50 % à chaque achat du même pouvoir dans la semaine */
export function prixPouvoir(d: Donnees, id: IdPouvoir, jour = aujourdhui()) {
  const l = lundi(jour), fin = decaler(l, 7)
  const deja = d.vie_suivi.filter((s) => s.id.startsWith('achat_') && s.objectif_id === `pv:${id}` && s.jour >= l && s.jour < fin).length
  const prevoyance = rangTalent(d, 'prevoyance') && (id === 'bouclier' || id === 'gel') ? 0.5 : 1
  return arrondir5(pouvoir(id).prix * (1 + 0.5 * deja) * remise(d) * prevoyance)
}
export const prixCosmetique = (d: Donnees, c: Cosmetique) => (c.prix == null ? null : c.prix === 0 ? 0 : arrondir5(c.prix * remise(d) * (rangTalent(d, 'mecene') ? 0.7 : 1)))
export const prixReinitialiser = (d: Donnees) => arrondir5(PRIX_REINITIALISER * remise(d))
/** ✦ Éveiller un thème : titres lumineux, décor intensifié, étincelles et barre d'onglets qui brille */
const PRIX_EVEIL: Record<Rarete, number> = { fer: 150, commun: 150, rare: 200, epique: 300, legendaire: 400, mythique: 500 }
export const prixEveil = (d: Donnees, c: Cosmetique) => arrondir5(PRIX_EVEIL[c.rarete] * remise(d))

/** Talent Seconde chance : une relance offerte par semaine */
export const relanceGratuite = (d: Donnees, jour = aujourdhui()) => rangTalent(d, 'seconde') > 0
  && !d.vie_suivi.some((s) => s.objectif_id === 'pv:relance' && s.note === 'gratuit' && s.jour >= lundi(jour) && s.jour < decaler(lundi(jour), 7))

/** Pourquoi tu ne peux pas (encore) apprendre ce talent (null = c'est possible) */
export function raisonTalent(a: EtatArsenal, b: Branche, i: number): string | null {
  const t = b.talents[i]
  if (a.rangs[t.id] >= t.max) return 'Rang maximum atteint'
  if (i > 0 && !a.rangs[b.talents[i - 1].id]) return `Apprends d'abord « ${b.talents[i - 1].nom} »`
  const dansBranche = somme(b.talents.map((x) => a.rangs[x.id]))
  if (dansBranche < t.requis) return `Place ${t.requis - dansBranche} point${t.requis - dansBranche > 1 ? 's' : ''} de plus dans ${b.nom}`
  if (a.points < 1) return 'Plus de point : le prochain arrive au niveau suivant'
  return null
}
export const verrouille = (a: EtatArsenal, b: Branche, i: number) => {
  const r = raisonTalent(a, b, i)
  return !a.rangs[b.talents[i].id] && !!r && !r.startsWith('Plus de point')
}

// ---------------------------------------------------------------- 🛍️ Tes vraies récompenses
// Une récompense = une ligne « vie_objectifs » de type 'recompense' (cible = prix en pièces).
// L'acheter = une ligne achat_ (objectif_id rc:<id>, note = son nom, pour l'historique même si tu la retires).
export const recompenses = (d: Donnees) => (d.vie_objectifs ?? []).filter((o) => o.type === 'recompense' && !o.archive)
  .sort((a, b) => (a.cible ?? 0) - (b.cible ?? 0) || a.cree_le.localeCompare(b.cree_le))
export const prixRecompense = (d: Donnees, o: ObjectifVie) => arrondir5((o.cible ?? 0) * remise(d))
export const achatsRecompenses = (d: Donnees) => d.vie_suivi.filter((s) => s.id.startsWith('achat_') && s.objectif_id.startsWith('rc:'))
  .sort((a, b) => b.jour.localeCompare(a.jour) || b.id.localeCompare(a.id))
export const nouvelleRecompense = (emoji: string, titre: string, prix: number): ObjectifVie => ({
  id: `rc${unique()}`, type: 'recompense', titre: titre.trim(), emoji: emoji.trim() || '🎁', categorie: 'Perso', cible: Math.max(5, Math.round(prix)),
  auto: null, echeance: null, etapes: null, cree_le: aujourdhui(), archive: 0, ordre: 0,
})
export const ligneAchatRecompense = (o: ObjectifVie, prix: number) => ({ ...ligneAchat(`rc:${o.id}`, prix), note: `${o.emoji} ${o.titre}` })

/**
 * Le catalogue : des récompenses prêtes à acheter, en plus des tiennes. Prix calés sur l'économie :
 * une bonne journée ≈ 6 🪙, une semaine active ≈ 60 🪙 (coffres compris). Petits plaisirs en une grosse semaine,
 * belles envies en deux à six semaines, gros lots en plusieurs mois : ils se méritent.
 */
export type Gamme = 'petit' | 'beau' | 'gros'
export const GAMMES: { id: Gamme; nom: string }[] = [
  { id: 'petit', nom: 'Petits plaisirs' }, { id: 'beau', nom: 'Belles envies' }, { id: 'gros', nom: 'Gros lots' },
]
const CATALOGUE: [Gamme, string, string, string, number][] = [
  ['petit', 'boisson', '☕', 'Ta boisson préférée en terrasse', 40],
  ['petit', 'douceur', '🍫', 'Une douceur, sans compter', 50],
  ['petit', 'episode', '📺', 'Un épisode de plus ce soir', 60],
  ['petit', 'balade', '🎧', 'Une balade en musique, sans but', 60],
  ['petit', 'cocooning', '🛁', 'Une soirée cocooning', 80],
  ['petit', 'grasse-mat', '😴', 'Une grasse matinée sans culpabilité', 90],
  ['beau', 'jeu', '🎮', 'Une soirée jeu vidéo', 120],
  ['beau', 'repas', '🍔', 'Un repas plaisir', 150],
  ['beau', 'cine', '🎬', 'Une séance de ciné', 200],
  ['beau', 'livre', '📚', 'Un livre ou une BD qui te fait envie', 250],
  ['beau', 'activite', '🧗', 'Une activité fun (escalade, karting…)', 350],
  ['beau', 'resto', '🍣', 'Un bon resto', 400],
  ['gros', 'off', '🧖', 'Un jour off complet, zéro obligation', 500],
  ['gros', 'massage', '💆', 'Un massage', 600],
  ['gros', 'tenue', '👕', 'Une nouvelle tenue de sport', 800],
  ['gros', 'concert', '🎟️', 'Une place de concert ou de match', 1000],
  ['gros', 'matos', '👟', 'Du nouveau matos', 1200],
  ['gros', 'weekend', '✈️', 'Un week-end ailleurs', 2500],
]
export const catalogue = (g: Gamme): ObjectifVie[] => CATALOGUE.filter(([x]) => x === g)
  .map(([, id, emoji, titre, prix]) => ({ ...nouvelleRecompense(emoji, titre, prix), id: `cat-${id}`, cree_le: '2026-12-09' }))

// ---------------------------------------------------------------- Le contenu d'un coffre
/** Tiré au sort quand tu l'ouvres (reproductible), puis gardé tel quel */
export function tirerContenu(d: Donnees, a: EtatArsenal, c: Coffre): Contenu {
  const flair = rangTalent(d, 'chance')
  const r = hasard(hacher(c.id) + 977 * flair)
  let rarete = c.rarete ?? auPoids<RareteCoffre>(r, [['commun', 50 - 10 * flair], ['rare', 30 + 3 * flair], ['epique', 14 + 4 * flair], ['legendaire', 5 + 2 * flair], ['mythique', 1 + flair]])
  if (c.min && ordre(rarete) < ordre(c.min)) rarete = c.min
  let pieces = arrondir5(PIECES[rarete] * (0.8 + r() * 0.4) * (1 + 0.1 * rangTalent(d, 'bourse')))
  const pouvoirs: Partial<Record<IdPouvoir, number>> = {}
  const nb = (rarete === 'commun' ? (r() < 0.5 ? 1 : 0) : NB_POUVOIRS[rarete]) + (rangTalent(d, 'magnat') ? 1 : 0)
  for (let k = 0; k < nb; k++) { const p = auPoids(r, POIDS_POUVOIRS); pouvoirs[p] = (pouvoirs[p] ?? 0) + 1 }
  let cosm: string | undefined
  if (r() < CHANCE_STYLE[rarete]) {
    const libres = COSMETIQUES.filter((x) => x.prix !== 0 && !x.deblocage && !x.effet && !a.style.possedes.has(x.id) && ordre(x.rarete) <= ordre(rarete))
    const meilleurs = libres.filter((x) => x.rarete === rarete)
    const choix = meilleurs.length ? meilleurs : libres
    if (choix.length) cosm = choix[Math.floor(r() * choix.length)].id
    else pieces += arrondir5(pieces / 2)   // tout le style est déjà à toi : des pièces à la place
  }
  return { r: rarete, pieces, pouvoirs, cosmetique: cosm, talents: rarete === 'mythique' ? 2 : rarete === 'legendaire' ? 1 : 0 }
}

// ---------------------------------------------------------------- Les lignes à enregistrer
const ligne = (id: string, objectif_id: string, valeur: number, note: string | null): SuiviVie => ({ id, objectif_id, jour: aujourdhui(), valeur, note })
const unique = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`
export const ligneAchat = (objet: string, prix: number) => ligne(`achat_${unique()}`, objet, prix, 'achat')
export const ligneUsage = (d: Donnees, p: IdPouvoir, gratuit = false) => {
  const j = aujourdhui()
  return ligne(idPouvoir(j, p, usagesPouvoir(d, j, p)), `pv:${p}`, 1, gratuit ? 'gratuit' : 'pouvoir')
}
export const ligneTalent = (id: string, rang: number) => ligne(`talent_${id}`, 'talent', rang, null)
export const ligneStyle = (slot: Emplacement, id: string) => ligne(`equipe_${slot}`, id, 1, 'style')
export const ligneDepart = (niveau: number) => ligne(ID_DEPART, 'coffres', niveau, null)
export const ligneRegle = (report: number) => ligne(ID_REGLE, 'pieces', report, null)
export const ligneCoffre = (c: Coffre, contenu: Contenu) => ligne(c.id, 'coffre', 1, JSON.stringify(contenu))

/** Ce qu'un coffre contient, en lignes lisibles */
export function lignesContenu(c: Contenu) {
  const l: { emoji: string; texte: string; sous: string; couleur: string }[] = [
    { emoji: '🪙', texte: `+${c.pieces} pièces`, sous: 'à dépenser dans l\'Arsenal', couleur: '#e6c178' },
  ]
  for (const [id, n] of Object.entries(c.pouvoirs ?? {}) as [IdPouvoir, number][]) {
    const p = pouvoir(id)
    l.push({ emoji: p.emoji, texte: `${p.nom} ×${n}`, sous: 'pouvoir', couleur: p.couleur })
  }
  if (c.cosmetique) {
    const x = cosmetique(c.cosmetique)
    if (x) l.push({ emoji: x.slot === 'theme' ? '🎨' : x.slot === 'cadre' ? '💍' : '🏷️', texte: x.nom, sous: `${x.slot === 'theme' ? 'Thème' : x.slot === 'cadre' ? 'Cadre' : 'Titre'} ${RARETES[x.rarete].nom}`, couleur: RARETES[x.rarete].couleur })
  }
  if (c.talents) l.push({ emoji: '🌳', texte: `+${c.talents} point${c.talents > 1 ? 's' : ''} de talent`, sous: 'à placer dans ton arbre', couleur: '#3ddc97' })
  return l
}

/**
 * La récupération : UN seul score, qui répond à « combien d'énergie j'ai aujourd'hui ? ».
 *  - 65 % ta Body Battery au réveil (Garmin)
 *  - 35 % tes chiffres au repos (VFC, FC, sommeil, respiration) comparés à tes 28 derniers jours
 * Le calcul est fait par la synchro (recuperation.py) : ici, seulement les seuils et les poids à afficher.
 *
 * ⚠️ Garder les mêmes valeurs que dans recuperation.py.
 */
import type { Couleur, Donnees, Recup } from './types.js'

export const POIDS_BATTERIE = 65
export const POIDS_REPOS = 35
export const SEUIL_VERT = 80
export const SEUIL_JAUNE = 50
export const couleurRecup = (score: number): Couleur => (score >= SEUIL_VERT ? '🟢' : score >= SEUIL_JAUNE ? '🟡' : '🔴')

/** Avant ce jour, la récup n'utilisait que les chiffres au repos (vert dès 67) */
export const DEBUT_FUSION = '2026-12-22'
const ancienneCouleur = (score: number): Couleur => (score >= 67 ? '🟢' : score >= 34 ? '🟡' : '🔴')

/** Les récups telles qu'elles comptent pour les badges et trophées : les jours d'avant la fusion gardent leur
 *  ancien score, sinon des badges (et des XP) tomberaient d'un coup pour des jours déjà passés. */
export const recupsDuJeu = (d: Donnees): Pick<Recup, 'jour' | 'score' | 'couleur'>[] =>
  d.recup.map((r) => (r.jour < DEBUT_FUSION && r.score_repos != null
    ? { jour: r.jour, score: r.score_repos, couleur: ancienneCouleur(r.score_repos) } : r))

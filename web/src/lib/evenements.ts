/**
 * Ouvrir la roulette, l'Arsenal ou les coffres depuis n'importe où.
 * Rangé à part des écrans eux-mêmes : un bouton « Tourner » n'a pas besoin de charger tout le code de la roulette.
 */
export const EVENEMENT_ROULETTE = 'garmin-coach-roulette'
export const ouvrirRoulette = () => window.dispatchEvent(new Event(EVENEMENT_ROULETTE))

export type OngletArsenal = 'boutique' | 'pouvoirs' | 'talents' | 'style'
export const EVENEMENT_ARSENAL = 'garmin-coach-arsenal'
export const EVENEMENT_COFFRES = 'garmin-coach-coffres'
export const ouvrirArsenal = (o: OngletArsenal = 'pouvoirs') => window.dispatchEvent(new CustomEvent(EVENEMENT_ARSENAL, { detail: o }))
export const ouvrirCoffres = () => window.dispatchEvent(new Event(EVENEMENT_COFFRES))

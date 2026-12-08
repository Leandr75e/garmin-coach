/**
 * Ta vitrine : les 3 badges que tu épingles sur ta carte de niveau, et le titre que tu portes
 * (un titre se gagne en complétant une collection). Gardé sur le téléphone.
 */
import { useEffect, useState } from 'react'

const CLE_VITRINE = 'garmin-coach-vitrine'
const CLE_TITRE = 'garmin-coach-titre'
const EVENEMENT = 'garmin-coach-vitrine'
export const MAX_VITRINE = 3

function lire<T>(cle: string, defaut: T): T {
  try { return (JSON.parse(localStorage.getItem(cle) ?? 'null') as T | null) ?? defaut } catch { return defaut }
}
function ecrire(cle: string, valeur: unknown) {
  try { localStorage.setItem(cle, JSON.stringify(valeur)) } catch { /* plein */ }
  window.dispatchEvent(new Event(EVENEMENT))
}

export function useVitrine() {
  const [epingles, setEpingles] = useState<string[]>(() => lire(CLE_VITRINE, []))
  const [titre, setTitre] = useState<string | null>(() => lire(CLE_TITRE, null))
  useEffect(() => {
    const maj = () => { setEpingles(lire(CLE_VITRINE, [])); setTitre(lire(CLE_TITRE, null)) }
    window.addEventListener(EVENEMENT, maj)
    return () => window.removeEventListener(EVENEMENT, maj)
  }, [])
  return {
    epingles,
    titre,
    /** Épingle ou retire un badge (au-delà de 3, le plus ancien laisse sa place) */
    basculer: (id: string) => {
      const l = lire<string[]>(CLE_VITRINE, [])
      ecrire(CLE_VITRINE, l.includes(id) ? l.filter((x) => x !== id) : [...l, id].slice(-MAX_VITRINE))
    },
    /** Porter le titre d'une collection (null = le titre de ton niveau) */
    porter: (collection: string | null) => ecrire(CLE_TITRE, collection),
  }
}

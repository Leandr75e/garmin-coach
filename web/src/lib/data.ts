import { supabase, MODE_DEMO } from './supabase'
import { aujourdhui, decaler } from './dates'
import type { Donnees, Journal, Progression } from './types'

const CACHE = 'garmin-coach-donnees'

/** Dernières données connues (pour afficher l'app instantanément, même sans réseau) */
export function donneesEnCache(): Donnees | null {
  try {
    const t = localStorage.getItem(CACHE)
    return t ? JSON.parse(t) : null
  } catch {
    return null
  }
}

export async function chargerDonnees(): Promise<Donnees> {
  let d: Donnees
  if (MODE_DEMO) {
    d = { ...(await (await fetch('/demo.json')).json()), chargeLe: new Date().toISOString() }
  } else {
    const debut = decaler(aujourdhui(), -120)
    const lire = async (table: string, colonnes = '*', depuis = true) => {
      let q = supabase!.from(table).select(colonnes).order('jour')
      if (depuis) q = q.gte('jour', debut)
      const { data, error } = await q
      if (error) throw new Error(`${table} : ${error.message}`)
      return data as any[]
    }
    const [recup, effort, sommeil, corps, journal, progression, activites] = await Promise.all([
      lire('recuperation'),
      lire('effort', 'jour,score,niveau,points_total,activites'),
      lire('sommeil'),
      lire('corps'),
      lire('journal', '*', false),
      lire('progression', '*', false),
      lire('activites', 'id,jour,debut,type,nom,duree_min,distance_km,fc_moy,fc_max,calories'),
    ])
    d = { recup, effort, sommeil, corps, journal, progression, activites, chargeLe: new Date().toISOString() }
  }
  try {
    localStorage.setItem(CACHE, JSON.stringify(d))
  } catch { /* stockage plein ou indisponible : pas grave */ }
  return d
}

export async function enregistrerJournal(ligne: Journal) {
  if (MODE_DEMO) return
  const { error } = await supabase!.from('journal').upsert(ligne, { onConflict: 'jour' })
  if (error) throw new Error(error.message)
}

export async function enregistrerProgression(ligne: Progression) {
  if (MODE_DEMO) return
  const { error } = await supabase!.from('progression').upsert(ligne, { onConflict: 'jour,exercice' })
  if (error) throw new Error(error.message)
}

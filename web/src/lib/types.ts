// Les lignes des tableaux de la base (mêmes noms de colonnes que côté Python)
export type Couleur = '🟢' | '🟡' | '🔴'

export interface Recup {
  jour: string; score: number; couleur: Couleur
  vfc_ms: number; vfc_reference_ms: number; note_vfc: number
  fc_repos_bpm: number; fc_reference_bpm: number; note_fc: number
  note_sommeil: number
  respiration: number | null; respiration_reference: number | null; note_respiration: number | null
}
export interface Effort { jour: string; score: number; niveau: string; points_total: number; activites: string | null }
export interface Sommeil {
  jour: string; score: number | null; duree_totale_min: number | null
  profond_min: number | null; leger_min: number | null; paradoxal_min: number | null; eveille_min: number | null
  coucher: string | null; lever: string | null
}
export interface Corps {
  jour: string; respiration_nuit: number | null; respiration_min: number | null; respiration_max: number | null
  spo2_nuit: number | null; spo2_min: number | null; bb_reveil: number | null; bb_recharge: number | null
  stress_nuit: number | null
}
export interface Journal {
  jour: string; energie: number | null; moral: number | null
  douleurs: string | null; douleur_intensite: number | null
  seance_hier: string | null; rpe_hier: number | null
  alcool_verres: number | null; boisson_energisante: number | null; nuit_blanche: number | null
  cafeine_tard: number | null; ecran_tard: number | null; repas_tard: number | null
  jeune_heures: number | null; malade: number | null; note: string | null
}
export interface Progression { jour: string; exercice: string; valeur: number; unite: string; note: string | null }
export interface Activite {
  id: number; jour: string; debut: string; type: string; nom: string | null
  duree_min: number | null; distance_km: number | null; fc_moy: number | null; fc_max: number | null
  calories: number | null
}

export interface Donnees {
  recup: Recup[]; effort: Effort[]; sommeil: Sommeil[]; corps: Corps[]
  journal: Journal[]; progression: Progression[]; activites: Activite[]
  seances: SeanceFaite[]
  chargeLe: string   // quand ces données ont été chargées
}

/** Une séance faite avec le mode séance (details = liste des séries, en JSON) */
export interface SeanceFaite {
  id: string; jour: string; cle: string; nom: string; plan: string; debut: string
  duree_min: number; rpe: number | null; note: string | null; details: string
}
export interface SerieFaite { exo: string; nom: string; serie: number; bras: 'gauche' | 'droit' | null; valeur: number; unite: string }

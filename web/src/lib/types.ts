// Les lignes des tableaux de la base (mêmes noms de colonnes que côté Python)
export type Couleur = '🟢' | '🟡' | '🔴'

export interface Recup {
  jour: string; score: number; couleur: Couleur
  vfc_ms: number; vfc_reference_ms: number; note_vfc: number
  fc_repos_bpm: number; fc_reference_bpm: number; note_fc: number
  note_sommeil: number
  respiration: number | null; respiration_reference: number | null; note_respiration: number | null
  // score = Body Battery au réveil + chiffres au repos (voir lib/recup.ts). Absents avant la première synchro après la fusion.
  body_battery?: number | null; score_repos?: number | null
}
export interface Effort {
  jour: string; score: number; niveau: string; points_total: number; activites: string | null
  points_reste_journee?: number | null; mesure_jusqua?: string | null   // heure de la dernière mesure de FC
}
/** Body Battery de la journée (dernière valeur connue et son heure) */
export interface Energie { jour: string; bb_actuel: number | null; bb_heure: string | null; bb_charge: number | null; bb_drain: number | null }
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
  // Depuis le 11/12/2026 (absents des QCM plus anciens) — le QCM du matin, rangé par moment :
  //   jeune_heures = jeûne EN COURS ce matin (heures depuis le dernier repas) ;
  //   stress_hier (1 à 5) et jeune_hier (heures) = ta journée d'HIER
  stress_hier?: number | null; jeune_hier?: number | null
}
export interface Progression { jour: string; exercice: string; valeur: number; unite: string; note: string | null }
export interface Activite {
  id: number; jour: string; debut: string; type: string; nom: string | null
  duree_min: number | null; distance_km: number | null; fc_moy: number | null; fc_max: number | null
  calories: number | null
}

/** Pas et minutes actives de la journée (montre) */
export interface ActiviteJour { jour: string; pas: number | null; distance_km: number | null; minutes_moderees: number | null; minutes_intenses: number | null; calories_actives: number | null }

export interface Donnees {
  recup: Recup[]; effort: Effort[]; sommeil: Sommeil[]; corps: Corps[]
  journal: Journal[]; progression: Progression[]; activites: Activite[]
  seances: SeanceFaite[]
  vie_objectifs: ObjectifVie[]; vie_suivi: SuiviVie[]
  energie: Energie[]
  activite_jour: ActiviteJour[]
  deblocages: { id: string; jour: string }[]   // dates d'obtention des badges et paliers (sauvegardées en ligne)
  forme?: { jour: string; vo2max: number | null }[]   // VO2max Garmin (après les courses en extérieur)
  profil?: { cle: string; valeur: string }[]           // sexe, année de naissance (pour se comparer à sa tranche d'âge)
  chargeLe: string   // quand ces données ont été chargées
}

/** Une séance faite avec le mode séance (details = liste des séries, en JSON) */
export interface SeanceFaite {
  id: string; jour: string; cle: string; nom: string; plan: string; debut: string
  duree_min: number; rpe: number | null; note: string | null; details: string
}
export interface SerieFaite { exo: string; nom: string; serie: number; bras: 'gauche' | 'droit' | null; valeur: number; unite: string }

/** Objectifs de vie : habitude quotidienne, objectif de la semaine, projet moyen ou long terme */
export type TypeVie = 'habitude' | 'hebdo' | 'moyen' | 'long' | 'tache' | 'recompense'   // tache : ta to-do (lib/todo.ts) · recompense : boutique (lib/arsenal.ts)
export interface ObjectifVie {
  id: string; type: TypeVie; titre: string; emoji: string; categorie: string
  cible: number | null        // hebdo : nombre de fois par semaine
  auto: string | null         // habitude validée toute seule (voir lib/vie.ts)
  echeance: string | null     // projets : date visée
  etapes: string | null       // projets : JSON [{ id, titre, fait, le }]
  cree_le: string; archive: number; ordre: number
}
export interface SuiviVie { id: string; objectif_id: string; jour: string; valeur: number; note: string | null }
export interface Etape { id: string; titre: string; fait: boolean; le: string | null }

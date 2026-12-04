/** Tout ce qu'on calcule pour un jour donné (utilisé par plusieurs écrans) */
import { genererConseils, listeDouleurs } from './conseils.js'
import { aujourdhui } from './dates.js'
import type { Donnees } from './types.js'

export function analyseDuJour(d: Donnees, jour = aujourdhui()) {
  const recup = d.recup.find((r) => r.jour === jour) ?? null
  const qcm = d.journal.find((j) => j.jour === jour) ?? null
  const corps = d.corps.find((c) => c.jour === jour) ?? null
  const nuit = d.sommeil.find((s) => s.jour === jour) ?? null
  const avant = d.journal.filter((j) => j.jour < jour).slice(-7)
  const charge = d.effort.filter((e) => e.jour < jour).map((e) => e.points_total)
  const resultat = genererConseils(recup, qcm, {
    vfc: d.recup.filter((r) => r.jour <= jour).map((r) => r.vfc_ms),
    vfcRef: d.recup.filter((r) => r.jour <= jour).map((r) => r.vfc_reference_ms),
    fcRepos: d.recup.filter((r) => r.jour <= jour).map((r) => r.fc_repos_bpm),
    fcRef: d.recup.filter((r) => r.jour <= jour).map((r) => r.fc_reference_bpm),
    rpe: [...avant.map((j) => j.rpe_hier), ...(qcm ? [qcm.rpe_hier] : [])],
    douleurs: avant.map((j) => listeDouleurs(j.douleurs)),
    sommeilMin: nuit?.duree_totale_min ?? null,
    charge,
    spo2Min: corps?.spo2_min ?? null,
  })
  return { jour, recup, qcm, corps, nuit, charge, ...resultat }
}

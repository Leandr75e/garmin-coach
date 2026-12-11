/**
 * 🧪 Tests du QCM du matin : chaque réponse compte pour le bon jour (jeûne en cours vs jeûne d'hier, stress d'hier).
 * Lancer : npm test (depuis web/).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { genererConseils, type Historique } from '../src/lib/conseils'
import { FACTEURS } from '../src/lib/correlations'
import type { Donnees, Journal } from '../src/lib/types'

const h: Historique = { vfc: [], vfcRef: [], rpe: [], douleurs: [], sommeilMin: null, charge: [], spo2Min: null }
const qcm = (x: Partial<Journal>): Journal => ({
  jour: '2026-12-12', energie: 3, moral: 3, douleurs: '', douleur_intensite: 0, seance_hier: 'aucune', rpe_hier: null,
  alcool_verres: 0, boisson_energisante: 0, nuit_blanche: 0, cafeine_tard: 0, ecran_tard: 0, repas_tard: 0,
  jeune_heures: 0, malade: 0, note: null, ...x,
})
const textes = (q: Journal) => genererConseils(null, q, h).conseils.map((c) => c.texte).join(' | ')

test("un jeûne d'hier ne fait pas croire que tu es à jeun aujourd'hui", () => {
  const r = genererConseils(null, qcm({ jeune_hier: 20 }), h)
  assert.ok(!r.conseils.some((c) => c.texte.startsWith('En jeûne depuis')))
  assert.match(textes(qcm({ jeune_hier: 20 })), /20 h de jeûne hier/)
  assert.match(textes(qcm({ jeune_heures: 18 })), /En jeûne depuis 18 h/)
})

test("le stress d'hier donne un conseil, et une journée énorme réduit l'effort conseillé", () => {
  const calme = genererConseils(null, qcm({ stress_hier: 2 }), h)
  const fort = genererConseils(null, qcm({ stress_hier: 4 }), h)
  const enorme = genererConseils(null, qcm({ stress_hier: 5 }), h)
  assert.ok(!/stress/i.test(calme.conseils.map((c) => c.texte).join()))
  assert.match(fort.conseils.map((c) => c.texte).join(), /stress/)
  assert.ok(enorme.effortMax <= 13)
  assert.deepEqual([fort.effortMin, fort.effortMax], [calme.effortMin, calme.effortMax])
})

test("les anciens QCM (sans les nouvelles questions) marchent toujours", () => {
  const ancien = qcm({})
  delete ancien.stress_hier; delete ancien.jeune_hier
  assert.doesNotThrow(() => genererConseils(null, ancien, h))
  const d = { journal: [ancien] } as unknown as Donnees
  assert.equal(FACTEURS.find((f) => f.id === 'stress')!.valeur(d, ancien.jour), null)
})

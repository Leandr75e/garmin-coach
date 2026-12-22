/** 🧪 Tests de la séance chronométrée sur la montre (actif / repos). Lancer : npm test (depuis web/). */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { seriesFaites, tempsSousTension } from '../src/lib/compteurs'
import { seanceChrono } from '../src/lib/montre'
import { PLANNING, SEANCES } from '../src/lib/programme'
import type { Donnees } from '../src/lib/types'

const vide = () => ({ recup: [], effort: [], sommeil: [], corps: [], journal: [], progression: [], activites: [], seances: [],
  vie_objectifs: [], vie_suivi: [], energie: [], activite_jour: [], deblocages: [], chargeLe: '' }) as unknown as Donnees
/** Midi, le premier jour (à partir du lundi 14/12/2026) qui a (ou n'a pas) une séance au planning */
const midi = (avecSeance: boolean) => {
  for (let i = 0; i < 7; i++) { const j = new Date(2026, 11, 14 + i, 12); if (!!PLANNING.A[j.getDay()] === avecSeance) return j }
  throw new Error('planning sans jour de ce type')
}
const envoi = (j: Date, x = {}) => ({ debut: j.getTime() / 1000, dureeMin: 42, blocs: [40, 65, 30], repos: 1500, ...x })

test("la séance chronométrée est celle prévue ce jour-là, puis une séance libre", () => {
  const d = vide(), j = midi(true)
  const s = seanceChrono(d, envoi(j), 'montre-1')
  assert.ok(SEANCES[s.cle], `séance inconnue : ${s.cle}`)
  assert.equal(s.duree_min, 42)
  assert.match(s.note, /^2 min actif · 25 min repos/)
  d.seances.push(s)
  assert.equal(seanceChrono(d, envoi(j), 'montre-2').cle, 'libre')
  assert.equal(seriesFaites(d), 3)
  assert.equal(tempsSousTension(d), 0)   // un chrono n'est pas un maintien
})

test('un jour de repos donne une séance libre', () => {
  assert.equal(seanceChrono(vide(), envoi(midi(false)), 'montre-1').cle, 'libre')
})

test('des valeurs bizarres ne cassent rien', () => {
  const s = seanceChrono(vide(), envoi(midi(true), { dureeMin: NaN, blocs: ['x', -5, null, 1e12, 20], repos: undefined }), 'montre-1')
  assert.equal(s.duree_min, 1)
  assert.deepEqual(JSON.parse(s.details).map((x: { valeur: number }) => x.valeur), [21600, 20])
})

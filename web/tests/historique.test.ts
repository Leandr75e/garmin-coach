/** 🧪 Tests de l'historique des séances (app + Garmin, sans doublon). Lancer : npm test (depuis web/). */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { historiqueSeances } from '../src/lib/historique'
import type { Donnees } from '../src/lib/types'

const garmin = (id: number, debut: string, nom: string, type = 'strength_training') =>
  ({ id, jour: debut.slice(0, 10), debut, type, nom, duree_min: 60, distance_km: null, fc_moy: 90, fc_max: 130, calories: 200 })
const app = (id: string, debut: Date) =>
  ({ id, jour: '2026-12-10', cle: 'oah2', nom: 'OAH 2', plan: 'A', debut: debut.toISOString(), duree_min: 60, rpe: null, note: null, details: '[{},{}]' })
const donnees = (seances: unknown[], activites: unknown[]) => ({ seances, activites }) as unknown as Donnees

test("une séance que seul Garmin a reçue apparaît quand même dans l'historique", () => {
  const h = historiqueSeances(donnees([], [garmin(1, '2026-12-10 18:18:03', 'OAH 2'), garmin(2, '2026-12-09 18:00:00', 'Musculation'), garmin(3, '2026-12-08 18:00:00', 'Paris', 'running')]))
  assert.deepEqual(h.map((s) => s.nom), ['OAH 2', 'Calisthénie'])
})

test("la même séance reçue par l'app et par Garmin ne compte qu'une fois", () => {
  const h = historiqueSeances(donnees([app('montre-1', new Date(2026, 11, 10, 18, 18))], [garmin(1, '2026-12-10 18:18:03', 'OAH 2')]))
  assert.equal(h.length, 1)
  assert.equal(h[0].series, 2)
  assert.equal(h[0].fc_moy, 90)
})

test('deux séances différentes le même jour restent séparées', () => {
  const h = historiqueSeances(donnees([app('montre-1', new Date(2026, 11, 10, 9, 0))], [garmin(1, '2026-12-10 18:18:03', 'OAH 2')]))
  assert.equal(h.length, 2)
})

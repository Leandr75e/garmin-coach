/**
 * 🧪 Tests de la récupération fusionnée (Body Battery + chiffres au repos).
 * Lancer : npm test (depuis web/).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { couleurRecup, POIDS_BATTERIE, POIDS_REPOS, recupsDuJeu, SEUIL_JAUNE, SEUIL_VERT } from '../src/lib/recup'
import type { Donnees } from '../src/lib/types'

test('les poids et les seuils affichés sont ceux du calcul (recuperation.py)', () => {
  const py = readFileSync(new URL('../../recuperation.py', import.meta.url), 'utf8')
  assert.equal(Number(py.match(/^POIDS_BATTERIE = ([\d.]+)/m)![1]), POIDS_BATTERIE / 100)
  assert.equal(POIDS_BATTERIE + POIDS_REPOS, 100)
  assert.deepEqual(py.match(/^SEUILS = \((\d+), (\d+)\)/m)!.slice(1).map(Number), [SEUIL_VERT, SEUIL_JAUNE])
  assert.deepEqual([80, 79, 50, 49].map(couleurRecup), ['🟢', '🟡', '🟡', '🔴'])
})

test("les jours d'avant la fusion gardent leur ancien score pour les badges", () => {
  const d = { recup: [
    { jour: '2026-12-21', score: 96, couleur: '🟢', score_repos: 60, body_battery: 100 },
    { jour: '2026-12-22', score: 86, couleur: '🟢', score_repos: 60, body_battery: 100 },
    { jour: '2026-12-20', score: 70, couleur: '🟢' },   // ligne d'avant la première synchro : telle quelle
  ] } as unknown as Donnees
  assert.deepEqual(recupsDuJeu(d).map((r) => [r.score, r.couleur]), [[60, '🟡'], [86, '🟢'], [70, '🟢']])
})

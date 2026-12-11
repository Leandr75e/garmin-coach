/**
 * 🧪 Tests des missions du jour : le tirage ne change jamais le passé, et la variété est garantie.
 * Lancer : npm test (depuis web/).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decaler } from '../src/lib/dates'
import type { Donnees } from '../src/lib/types'
import { DEBUT_VARIETE, missionCochable, missionsDuJour, MONTRE, optionsRoulette, QUOTIDIEN_V3, TOUTES_MISSIONS } from '../src/lib/vie'

const CORPS = ['Sport', 'Santé', 'Sommeil', 'Nutrition']
const tires = (j: string) => missionsDuJour(j).slice(3, 5)   // après QCM, plan, to-do ; avant la roulette

test("les tirages d'avant la variété ne bougent pas (les missions cochées gardent leur sens)", () => {
  // Relevé avant le changement : modifier les listes ne doit jamais réécrire le passé
  assert.deepEqual(missionsDuJour('2026-11-30').map((m) => m.id), ['qcm', 'plan', 'marche', 'sucre', 'coucher-soir'])
  assert.deepEqual(missionsDuJour('2026-12-01').map((m) => m.id), ['qcm', 'plan', 'ecran-loisir', 'poignets', 'inconfort'])
  assert.deepEqual(optionsRoulette('2026-12-02').map((m) => m.id), ['puzzles', 'etirements', 'sucre'])
})

test('depuis le 12 décembre : chaque jour 6 missions, dont 1 « corps » et 1 « tête »', () => {
  for (let j = DEBUT_VARIETE, k = 0; k < 120; j = decaler(j, 1), k++) {
    const ms = missionsDuJour(j), [a, b] = tires(j)
    assert.equal(ms.length, 6, j)
    assert.ok(CORPS.includes(a.categorie), `${j} : ${a.id} devrait être « corps »`)
    assert.ok(!CORPS.includes(b.categorie), `${j} : ${b.id} devrait être « tête »`)
  }
})

test('toutes les nouvelles missions tombent, et pas deux fois de suite', () => {
  const vues = new Set<string>()
  let veille: string[] = []
  for (let j = DEBUT_VARIETE, k = 0; k < 70; j = decaler(j, 1), k++) {
    const ids = tires(j).map((m) => m.id)
    ids.forEach((id) => vues.add(id))
    assert.ok(!ids.some((id) => veille.includes(id)), `${j} : même mission que la veille`)
    veille = ids
  }
  for (const m of QUOTIDIEN_V3) assert.ok(vues.has(m.id), `${m.id} ne tombe jamais`)
})

test('les ids des missions sont uniques et les nouvelles se cochent (montre comprise)', () => {
  assert.equal(new Set(TOUTES_MISSIONS.map((m) => m.id)).size, TOUTES_MISSIONS.length)
  for (let j = DEBUT_VARIETE, k = 0; k < 40; j = decaler(j, 1), k++)
    for (const m of tires(j)) assert.equal(!!missionCochable(j, m.id), !m.auto, `${j} : ${m.id}`)
})

test('« faire mieux que la dernière fois » est validée par le carnet', () => {
  const p = (jour: string, valeur: number) => ({ jour, exercice: 'Tractions', valeur, unite: 'reps', note: null })
  const d = { progression: [p('2026-12-10', 8), p('2026-12-12', 8)] } as unknown as Donnees
  assert.equal(MONTRE.progres.test(d, '2026-12-12'), true)
  const moins = { progression: [p('2026-12-10', 8), p('2026-12-12', 7)] } as unknown as Donnees
  assert.equal(MONTRE.progres.test(moins, '2026-12-12'), false)
})

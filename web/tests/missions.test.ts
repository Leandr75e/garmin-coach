/**
 * 🧪 Tests des missions du jour : le tirage ne change jamais le passé, et la variété est garantie.
 * Lancer : npm test (depuis web/).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decaler } from '../src/lib/dates'
import type { Donnees } from '../src/lib/types'
import { DEFIS, PRECISIONS } from '../src/lib/defis'
import { DEBUT_CONCRET, DEBUT_SANS_ROUTINE, DEBUT_VARIETE, HEBDO, HEBDO_PROFIL, missionCochable, missionsDeLaSemaine, missionsDuJour, MONTRE, optionsRoulette, QUOTIDIEN_V3, TOUTES_MISSIONS } from '../src/lib/vie'

const CORPS = ['Sport', 'Santé', 'Sommeil', 'Nutrition']
// Les missions tirées au sort : entre les fixes (QCM, plan, to-do, puis le plan seul) et la roulette
const tires = (j: string) => missionsDuJour(j).slice(j >= DEBUT_SANS_ROUTINE ? 1 : 3, 5)

test("les tirages d'avant la variété ne bougent pas (les missions cochées gardent leur sens)", () => {
  // Relevé avant le changement : modifier les listes ne doit jamais réécrire le passé
  assert.deepEqual(missionsDuJour('2026-11-30').map((m) => m.id), ['qcm', 'plan', 'marche', 'sucre', 'coucher-soir'])
  assert.deepEqual(missionsDuJour('2026-12-01').map((m) => m.id), ['qcm', 'plan', 'ecran-loisir', 'poignets', 'inconfort'])
  assert.deepEqual(optionsRoulette('2026-12-02').map((m) => m.id), ['puzzles', 'etirements', 'sucre'])
})

test('du 12 au 14 décembre : 1 « corps » et 1 « tête » ; ces jours-là ne bougent plus', () => {
  assert.deepEqual(missionsDuJour('2026-12-14').map((m) => m.id), ['qcm', 'plan', 'todo', 'poignets', 'repousse', 'roulette'])
  for (let j = DEBUT_VARIETE; j < DEBUT_SANS_ROUTINE; j = decaler(j, 1)) {
    const [a, b] = tires(j)
    assert.ok(CORPS.includes(a.categorie) && !CORPS.includes(b.categorie), j)
  }
})

test('depuis le 15 décembre : plus de QCM ni de to-do, 6 missions dont 2 « corps » et 2 « tête »', () => {
  for (let j = DEBUT_SANS_ROUTINE, k = 0; k < 120; j = decaler(j, 1), k++) {
    const ms = missionsDuJour(j), t = tires(j)
    assert.equal(ms.length, 6, j)
    assert.equal(new Set(ms.map((m) => m.id)).size, 6, `${j} : mission en double`)
    assert.ok(!ms.some((m) => m.id === 'qcm' || m.id === 'todo'), j)
    assert.deepEqual(t.map((m) => CORPS.includes(m.categorie)), [true, true, false, false], j)
    // Une mission ne revient pas avant 4 jours (même au changement de cycle)
    const avant = [1, 2, 3].flatMap((n) => tires(decaler(j, -n)).map((m) => m.id))
    if (decaler(j, -3) >= DEBUT_SANS_ROUTINE) assert.ok(!t.some((m) => avant.includes(m.id)), `${j} : mission déjà tombée ces 3 derniers jours`)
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

test('missions concrètes : plus de « zone de confort », une consigne, et pas deux fois le même défi en un mois', () => {
  const dernier = new Map<string, { titre: string; jour: string }>()
  for (let j = DEBUT_CONCRET, k = 0; k < 400; j = decaler(j, 1), k++) {
    for (const m of tires(j)) {
      assert.ok(!/zone de confort/.test(m.titre), j)
      if (!DEFIS[m.id]) continue
      assert.ok(m.detail, `${j} : ${m.id} sans consigne`)
      const avant = dernier.get(m.id)
      assert.ok(!avant || avant.titre !== m.titre || avant.jour < decaler(j, -30), `${j} : ${m.id} répète le même défi`)
      dernier.set(m.id, { titre: m.titre, jour: j })
    }
  }
  // Avant le changement, les titres restent ceux que tu as vus
  assert.equal(missionsDuJour('2026-12-01').find((m) => m.id === 'inconfort')!.titre, 'Faire une chose qui te sort de ta zone de confort')
  assert.ok(missionsDeLaSemaine('2026-12-28').length === 4)
})

test('les défis visent des missions qui existent, et leurs titres tiennent sur la montre', () => {
  const ids = new Set([...TOUTES_MISSIONS, ...HEBDO, ...HEBDO_PROFIL].map((m) => m.id))
  for (const id of [...Object.keys(DEFIS), ...Object.keys(PRECISIONS)]) assert.ok(ids.has(id), id)
  for (const l of Object.values(DEFIS)) for (const [titre] of l) assert.ok(titre.length <= 60, `${titre} (${titre.length})`)
})

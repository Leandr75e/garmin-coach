/** 🧪 Tests de l'âge biologique estimé. Lancer : npm test (depuis web/). */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ageBiologique, AGE_MIN, evolutionAge } from '../src/lib/age'
import { aujourdhui, decaler } from '../src/lib/dates'
import type { Donnees } from '../src/lib/types'

/** 60 jours de mesures identiques, pour une personne de l'âge demandé */
function personne(age: number, x: { vo2?: number; fc?: number; pas?: number; nuit?: number }): Donnees {
  const jours = Array.from({ length: 60 }, (_, i) => decaler(aujourdhui(), -i))
  return {
    profil: [{ cle: 'sexe', valeur: 'homme' }, { cle: 'annee_naissance', valeur: String(new Date().getFullYear() - age) }],
    forme: x.vo2 ? [{ jour: jours[40], vo2max: x.vo2 }] : [],
    recup: x.fc ? jours.map((jour) => ({ jour, fc_repos_bpm: x.fc })) : [],
    activite_jour: x.pas ? jours.map((jour) => ({ jour, pas: x.pas })) : [],
    sommeil: x.nuit ? jours.map((jour) => ({ jour, duree_totale_min: x.nuit })) : [],
  } as unknown as Donnees
}

test("quelqu'un dans la moyenne a l'âge de ses papiers", () => {
  const a = ageBiologique(personne(45, { vo2: 40.45, fc: 65, pas: 5141, nuit: 450 }))!
  assert.equal(a.age, 45)
  assert.ok(Math.abs(a.annees) < 0.05)
})

test('chaque bonne habitude rajeunit, chaque mauvaise vieillit', () => {
  const base = { vo2: 40, fc: 65, pas: 5000, nuit: 450 }, an = (x: object) => ageBiologique(personne(45, { ...base, ...x }))!.annees
  assert.ok(an({ vo2: 50 }) < an({}) && an({ vo2: 32 }) > an({}))
  assert.ok(an({ fc: 50 }) < an({}) && an({ fc: 80 }) > an({}))
  assert.ok(an({ pas: 9000 }) < an({}) && an({ pas: 3000 }) > an({}))
  assert.ok(an({ nuit: 330 }) > an({}) && an({ nuit: 600 }) > an({}) && an({ nuit: 520 }) === an({}))
})

test('des chiffres extrêmes restent bornés', () => {
  const jeune = ageBiologique(personne(21, { vo2: 75, fc: 38, pas: 30000, nuit: 480 }))!
  assert.equal(jeune.age, AGE_MIN)
  assert.ok(jeune.plancher && jeune.annees > -12)
  const zero = ageBiologique(personne(45, { vo2: 40, pas: 1, nuit: 450 }))!
  assert.ok(Number.isFinite(zero.annees))
})

test("sans profil ou sans mesure du cœur, on n'invente pas d'âge", () => {
  assert.equal(ageBiologique({ ...personne(30, { fc: 60 }), profil: [] }), null)
  assert.equal(ageBiologique(personne(30, { pas: 9000, nuit: 450 })), null)
  assert.deepEqual(ageBiologique(personne(30, { fc: 60 }))!.facteurs.map((f) => f.id), ['fc'])
})

test("l'évolution compare seulement les mêmes mesures", () => {
  const stable = personne(40, { fc: 60, nuit: 450 })
  assert.ok(Math.abs(evolutionAge(stable, ageBiologique(stable)!)!) < 1e-9)
  const vo2Recente = { ...stable, forme: [{ jour: aujourdhui(), vo2max: 50 }] }   // pas de VO2max il y a un mois
  assert.equal(evolutionAge(vo2Recente, ageBiologique(vo2Recente)!), null)
})

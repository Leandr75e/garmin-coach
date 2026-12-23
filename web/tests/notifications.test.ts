/**
 * 🧪 Tests des notifications : on rejoue des journées entières sans rien envoyer.
 * Lancer : npm test (depuis web/).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decaler, iso } from '../src/lib/dates'
import { HORAIRES, PLANNING } from '../src/lib/programme'
import type { Donnees, SuiviVie } from '../src/lib/types'
import { idJour, missionsDuJour } from '../src/lib/vie'
import { candidats, choisir, journee, MAX_PAR_JOUR, REGLES, varier, type Intensite, type Message } from '../scripts/messages'

const vide = (): Donnees => ({
  recup: [], effort: [], sommeil: [], corps: [], journal: [], progression: [], activites: [], seances: [],
  vie_objectifs: [], vie_suivi: [], energie: [], activite_jour: [], deblocages: [], forme: [], profil: [], chargeLe: '',
})
const DEPART = '2026-12-21'   // un lundi
/** Un compte avec des nuits (lever 7h) et une récup de la couleur voulue */
function compte(couleur: string | null, coche = false): Donnees {
  const d = vide()
  for (let k = -10; k < 14; k++) {
    const jour = decaler(DEPART, k)
    d.sommeil.push({ jour, lever: `${jour} 07:00:00`, duree_totale_min: 430 } as any)
    if (couleur) d.recup.push({ jour, score: couleur === '🟢' ? 82 : couleur === '🟡' ? 55 : 21, couleur, vfc_ms: 60, vfc_reference_ms: 60, fc_repos_bpm: 50, fc_reference_bpm: 50 } as any)
    d.activite_jour.push({ jour, pas: 9100 } as any)
    if (coche) for (const m of missionsDuJour(jour)) if (!m.auto) d.vie_suivi.push({ id: idJour(m.id, jour), objectif_id: m.id, jour, valeur: 1, note: null } as SuiviVie)
  }
  return d
}
/** Rejoue des jours, un passage toutes les 30 min, comme le vrai robot */
function rejouer(d: Donnees, jours: number, intensite: Intensite, coupes: string[] = []) {
  const envois: { m: Message; quand: Date }[] = []
  for (let k = 0; k < jours * 48; k++) {
    const maintenant = new Date(`${DEPART}T06:07:00`)
    maintenant.setMinutes(maintenant.getMinutes() + k * 30)
    if (maintenant.getHours() >= 2 && maintenant.getHours() < 6) continue
    const c = candidats({ d, maintenant, intensite, deja: (cle) => envois.some((e) => e.m.cle === cle), derniereSynchro: maintenant.getTime() })
    const m = choisir(c, {
      intensite, voulu: (t) => !coupes.includes(t), nbDuJour: envois.filter((e) => journee(e.quand) === journee(maintenant)).length,
      minutesDepuis: envois.length ? (maintenant.getTime() - envois.at(-1)!.quand.getTime()) / 60000 : Infinity,
    })
    if (m) envois.push({ m, quand: maintenant })
  }
  return envois
}
const parJour = (l: ReturnType<typeof rejouer>) => Object.values(Object.groupBy(l, (e) => journee(e.quand))) as (typeof l)[]
const scenarios = [[null, false], ['🟢', false], ['🟡', false], ['🔴', false], ['🟢', true]] as const

test('jamais plus de 8 notifications par jour, et assez pour animer la journée', () => {
  for (const intensite of ['chill', 'normal', 'sans-pitie'] as const) for (const [couleur, coche] of scenarios) {
    for (const j of parJour(rejouer(compte(couleur, coche), 7, intensite))) {
      assert.ok(j.length <= REGLES[intensite].max && j.length <= MAX_PAR_JOUR, `${intensite} : ${j.length}`)
      if (intensite === 'normal' && !coche) assert.ok(j.length >= 6, `seulement ${j.length} : ${j.map((e) => e.m.cle)}`)
    }
  }
})

test("l'heure du coucher, la séance et les missions du soir gardent toujours leur place", () => {
  for (const intensite of ['chill', 'normal', 'sans-pitie'] as const) for (const j of parJour(rejouer(compte('🟢'), 7, intensite))) {
    const cles = j.map((e) => e.m.cle.split('_')[0]), jsem = new Date(`${journee(j[0].quand)}T12:00`).getDay()
    assert.ok(cles.includes('coucher'), `${intensite} ${cles}`)
    assert.ok(cles.includes('missions'), `${intensite} ${cles}`)
    if (PLANNING.A[jsem] && HORAIRES[jsem]) assert.ok(cles.includes('seance'), `${intensite} ${cles}`)
    if (jsem === 0) assert.ok(cles.includes('wrapped'), `${intensite} ${cles}`)
  }
})

test('un type coupé dans les réglages ne part jamais', () => {
  assert.ok(rejouer(compte('🟢'), 7, 'normal', ['jeu', 'coucher']).every((e) => !['jeu', 'coucher'].includes(e.m.type)))
})

test("les textes tiennent sur l'écran, sans trou, et changent d'un jour à l'autre", () => {
  for (const [couleur, coche] of scenarios) {
    const d = compte(couleur, coche), hier = new Map<string, string>()
    for (let j = 0; j < 14; j++) {
      const vus = new Map<string, string>()
      for (let h = 6 * 60; h < 24 * 60; h += 30) {
        const maintenant = new Date(`${decaler(DEPART, j)}T00:00:00`); maintenant.setMinutes(h)
        for (const m of candidats({ d, maintenant, intensite: 'normal', deja: () => false, derniereSynchro: maintenant.getTime() - 13 * 3600000 }).messages) {
          assert.ok(m.titre.length <= 50, `${m.titre} (${m.titre.length})`)
          assert.ok(m.texte.length <= 230, `${m.texte} (${m.texte.length})`)
          assert.ok(!/undefined|null|NaN| 0 XP|: \.|  /.test(m.titre + m.texte), m.titre + m.texte)
          if (!vus.has(m.cle.split('_')[0])) vus.set(m.cle.split('_')[0], m.titre)
        }
      }
      for (const [k, titre] of vus) if (['matin', 'coucher', 'missions', 'pierre'].includes(k)) assert.notEqual(hier.get(k), titre, k)
      hier.clear(); vus.forEach((v, k) => hier.set(k, v))
    }
  }
})

test('dans le rouge : pas de reproche pour une séance ratée', () => {
  assert.ok(rejouer(compte('🔴'), 7, 'sans-pitie').every((e) => !e.m.cle.startsWith('ratee_')))
})

test("après minuit, on compte encore pour la veille ; les versions tournent d'un cran par jour", () => {
  assert.equal(journee(new Date('2026-12-24T00:30:00')), '2026-12-23')
  assert.equal(iso(new Date('2026-12-24T00:30:00')), '2026-12-24')
  assert.deepEqual(new Set(['2026-12-23', '2026-12-24', '2026-12-25'].map((j) => varier(['a', 'b', 'c'], 'x', j))).size, 3)
})

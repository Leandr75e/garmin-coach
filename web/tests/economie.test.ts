/**
 * 🧪 Tests de l'économie de l'app (pièces, prix, coffres, style, succès) et du cache des calculs.
 * Lancer : npm test (depuis web/). Ils vérifient les règles, pas l'affichage : si un test casse après un changement,
 * c'est qu'une règle du jeu a bougé (exprès ou non).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  arsenal, COSMETIQUES, cosmetique, ligneAchat, ligneCoffre, ligneRegle, ligneStyle, ligneTalent, prixCosmetique, prixEveil, style, tirerContenu, XP_PAR_PIECE,
  type Contenu,
} from '../src/lib/arsenal'
import { badges, profil, RARETES } from '../src/lib/gamification'
import { ligneSuivi, nbUsages, parDonnees } from '../src/lib/memo'
import { moisAvant, nomMois, recapDisponible } from '../src/lib/recap'
import { NB_SECRETS, PIECES_BONUS } from '../src/lib/secrets'
import { lireDeblocages } from '../src/lib/deblocages'
import type { Donnees, SuiviVie } from '../src/lib/types'
import { historiqueJours, statsVie, usagesPouvoir } from '../src/lib/vie'
import { aujourdhui } from '../src/lib/dates'

/** Des données vides (un nouveau compte) */
const vide = (): Donnees => ({
  recup: [], effort: [], sommeil: [], corps: [], journal: [], progression: [], activites: [], seances: [],
  vie_objectifs: [], vie_suivi: [], energie: [], activite_jour: [], deblocages: [], forme: [], profil: [], chargeLe: new Date().toISOString(),
})
/** Les mêmes données, avec des lignes de suivi en plus (un nouvel objet, comme dans l'app) */
const avec = (d: Donnees, ...l: SuiviVie[]): Donnees => ({ ...d, vie_suivi: [...d.vie_suivi, ...l] })
const talent = (id: string, rang: number): SuiviVie => ({ ...ligneTalent(id, rang), jour: '2026-01-01' })

// ------------------------------------------------------------------ Cache des calculs
test('le cache rend le même résultat pour les mêmes données, et recalcule pour des nouvelles', () => {
  let appels = 0
  const f = parDonnees(() => ({ n: ++appels }))
  const d = vide()
  assert.equal(f(d), f(d))
  assert.equal(appels, 1)
  f(avec(d))
  assert.equal(appels, 2)
})

test('les calculs lourds sont gardés en mémoire (profil, arsenal, style, historique, stats)', () => {
  const d = vide()
  for (const calcul of [profil, arsenal, style, historiqueJours, statsVie, badges]) assert.equal((calcul as (x: Donnees) => unknown)(d), (calcul as (x: Donnees) => unknown)(d))
})

test("l'index du suivi retrouve une ligne et compte les usages d'un pouvoir", () => {
  const j = aujourdhui()
  const d = avec(vide(),
    { id: 'equipe_theme', objectif_id: 'theme-braise', jour: j, valeur: 1, note: 'style' },
    { id: `pv_${j}_relance_0`, objectif_id: 'pv:relance', jour: j, valeur: 1, note: 'pouvoir' },
    { id: `pv_${j}_relance_1`, objectif_id: 'pv:relance', jour: j, valeur: 1, note: 'pouvoir' },
    { id: `pv_${j}_gel_0`, objectif_id: 'pv:gel', jour: j, valeur: 1, note: 'pouvoir' })
  assert.equal(ligneSuivi(d, 'equipe_theme')?.objectif_id, 'theme-braise')
  assert.equal(ligneSuivi(d, 'rien'), undefined)
  assert.equal(nbUsages(d, `pv_${j}_relance_`), 2)
  assert.equal(usagesPouvoir(d, j, 'gel'), 1)
  assert.equal(usagesPouvoir(d, j, 'bouclier'), 0)
})

// ------------------------------------------------------------------ Niveau
test("un compte sans rien (XP négatif à cause des missions ratées) reste niveau 1 au lieu de planter", () => {
  const p = profil(vide())
  assert.equal(p.niveau, 1)
  assert.ok(Number.isFinite(p.xp))
})

// ------------------------------------------------------------------ Pièces
test('un achat retire exactement son prix des pièces', () => {
  const d = vide(), avant = arsenal(d).pieces
  assert.equal(arsenal(avec(d, ligneAchat('co:theme-braise', 150))).pieces, avant - 150)
  assert.equal(arsenal(avec(d, ligneAchat('pv:relance', 40), ligneAchat('ev:theme-aurore', 150))).pieces, avant - 190)
})

test("les pièces d'un coffre ouvert s'ajoutent", () => {
  const d = vide(), a = arsenal(d)
  const contenu: Contenu = { r: 'rare', pieces: 65, pouvoirs: {} }
  assert.equal(arsenal(avec(d, ligneCoffre(a.coffres[0], contenu))).pieces, a.pieces + 65)
})

/** Un compte où le nouveau tarif des pièces est déjà en place (rien reporté de l'ancien) */
const auNouveauTarif = () => avec(vide(), ligneRegle(0))

test("nouveau tarif : les pièces déjà gagnées ne bougent pas, les suivantes tombent à 1 pour 25 XP", () => {
  const qcm = (n: number) => Array.from({ length: n }, (_, i) => ({ jour: `2025-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}` })) as unknown as Donnees['journal']
  const d: Donnees = { ...vide(), journal: qcm(300) }, a = arsenal(d)
  assert.ok(a.xp > 0)
  assert.equal(a.regleConnue, false)
  const note = avec(d, ligneRegle(a.report)), b = arsenal(note)
  assert.equal(b.pieces, a.pieces)                        // le jour du changement : même solde
  assert.equal(b.regleConnue, true)
  const plus = arsenal({ ...note, journal: qcm(336) })
  assert.ok(plus.xp > b.xp)
  assert.equal(plus.gagnees - b.gagnees, Math.floor(plus.xp / XP_PAR_PIECE) - Math.floor(b.xp / XP_PAR_PIECE))
  assert.equal(plus.pieces - b.pieces, plus.gagnees - b.gagnees + plus.piecesBadges - b.piecesBadges)
})

test('les thèmes animés : en boutique, avec un effet et une description, jamais dans un coffre', () => {
  const animes = COSMETIQUES.filter((c) => c.effet), d = vide(), a = arsenal(d)
  assert.equal(animes.length, 7)
  for (const c of animes) assert.ok(c.prix && c.desc && c.halos && c.accent && c.couronne, c.id)
  for (let n = 0; n < 600; n++) {
    const x = tirerContenu(d, a, { id: `coffre_anime${n}`, source: 'test', min: 'legendaire', contenu: null }).cosmetique
    assert.ok(!x || !cosmetique(x)!.effet, x)
  }
})

test('un badge secret découvert rapporte son XP, ses pièces en bonus et son style', () => {
  const d = auNouveauTarif(), a = arsenal(d), p = profil(d)
  const secret = badges(d).find((b) => !b.ok && b.bonus?.style)!
  // découvert autrefois comme « succès caché » (s:…) : il compte toujours
  const d2: Donnees = { ...d, deblocages: [{ id: `s:${secret.id}`, jour: aujourdhui() }] }
  const b2 = badges(d2).find((b) => b.id === secret.id)!
  assert.equal(b2.ok, true)
  assert.equal(profil(d2).xp, p.xp + RARETES[secret.rarete].xp)
  const gagneesEnPlus = Math.floor(Math.max(0, profil(d2).xp) / XP_PAR_PIECE) - Math.floor(Math.max(0, p.xp) / XP_PAR_PIECE)
  assert.equal(arsenal(d2).pieces, a.pieces + PIECES_BONUS[secret.rarete] + gagneesEnPlus)
  assert.ok(style(d2).possedes.has(secret.bonus!.style!))
  assert.ok(!style(d).possedes.has(secret.bonus!.style!))
})

test('les bonus : badges secrets, Légendaires et Mythiques ; les pièces montent avec la rareté', () => {
  const ordre = ['fer', 'commun', 'rare', 'epique', 'legendaire', 'mythique'] as const
  for (let i = 1; i < ordre.length; i++) assert.ok(PIECES_BONUS[ordre[i]] > PIECES_BONUS[ordre[i - 1]])
  const liste = badges(vide()).filter((b) => !b.limite)
  assert.equal(liste.filter((b) => b.bonus?.style).length >= 11, true)
  for (const b of liste) {
    const attendu = !!b.secret || b.rarete === 'legendaire' || b.rarete === 'mythique'
    assert.equal(!!b.bonus?.pieces, attendu, b.id)
  }
  assert.equal(liste.filter((b) => b.bonus?.style).length + 6, NB_SECRETS)   // 6 badges à énigme sans style
  assert.equal(new Set(liste.map((b) => b.id)).size, liste.length)          // pas deux badges avec le même id
})

test('les dates des anciens succès cachés deviennent des dates de badge', () => {
  const dates = lireDeblocages([{ id: 's:aube', jour: '2026-12-01' }])!
  assert.equal(dates['b:aube'], '2026-12-01')
})

// ------------------------------------------------------------------ Prix
test('prix du style : offert, coffres seulement, remise du Marchand et du Mécène', () => {
  const d = vide(), braise = cosmetique('theme-braise')!
  assert.equal(prixCosmetique(d, cosmetique('theme-aurore')!), 0)
  assert.equal(prixCosmetique(d, cosmetique('theme-prisme')!), null)
  assert.equal(prixCosmetique(d, braise), 150)
  assert.equal(prixCosmetique(avec(d, talent('marchand', 2)), braise), 120)          // −20 %
  assert.equal(prixCosmetique(avec(d, talent('mecene', 1)), braise), 105)            // −30 %
  for (const c of COSMETIQUES) {
    const p = prixCosmetique(avec(d, talent('marchand', 3), talent('mecene', 1)), c)
    if (p) assert.equal(p % 5, 0, `${c.id} : prix arrondi à 5`)
  }
})

test("prix de l'éveil : selon la rareté du thème, avec la remise du Marchand", () => {
  const d = vide()
  assert.equal(prixEveil(d, cosmetique('theme-aurore')!), 150)
  assert.equal(prixEveil(d, cosmetique('theme-braise')!), 200)
  assert.equal(prixEveil(d, cosmetique('theme-prisme')!), 500)
  assert.equal(prixEveil(avec(d, talent('marchand', 1)), cosmetique('theme-prisme')!), 450)
})

// ------------------------------------------------------------------ Style
test('style : le thème acheté se porte, un thème non possédé ne se porte pas', () => {
  const d = vide()
  assert.equal(style(d).theme.id, 'theme-aurore')
  assert.equal(style(avec(d, ligneStyle('theme', 'theme-braise'))).theme.id, 'theme-aurore')     // pas acheté
  const achete = avec(d, ligneAchat('co:theme-braise', 150), ligneStyle('theme', 'theme-braise'))
  assert.equal(style(achete).theme.id, 'theme-braise')
  assert.equal(style(achete).eveil, false)
  const eveille = avec(achete, ligneAchat('ev:theme-braise', 200))
  assert.ok(style(eveille).eveilles.has('theme-braise'))
  assert.equal(style(eveille).eveil, true)
})

// ------------------------------------------------------------------ Coffres
test("un coffre donne toujours le même contenu (sur tous tes appareils), et jamais un style à débloquer", () => {
  const d = vide(), a = arsenal(d)
  const aDebloquer = new Set(COSMETIQUES.filter((c) => c.deblocage).map((c) => c.id))
  for (let n = 0; n < 400; n++) {
    const coffre = { id: `coffre_test${n}`, source: 'test', contenu: null }
    const c = tirerContenu(d, a, coffre)
    assert.deepEqual(tirerContenu(d, a, coffre), c)
    assert.ok(c.pieces > 0 && c.pieces % 5 === 0)
    if (c.cosmetique) {
      assert.ok(!aDebloquer.has(c.cosmetique), `${c.cosmetique} ne doit pas sortir d'un coffre`)
      assert.notEqual(cosmetique(c.cosmetique)!.prix, 0)
    }
  }
})

test('un coffre au moins Épique ne descend jamais en dessous', () => {
  const d = vide(), a = arsenal(d)
  for (let n = 0; n < 200; n++) {
    const c = tirerContenu(d, a, { id: `coffre_min${n}`, source: 'test', min: 'epique', contenu: null })
    assert.ok(['epique', 'legendaire', 'mythique'].includes(c.r))
  }
})

// ------------------------------------------------------------------ Récap du mois
test('récap : mois précédent et ouverture les 3 premiers jours', () => {
  assert.equal(moisAvant('2027-01'), '2026-12')
  assert.equal(nomMois('2026-11'), 'novembre')
  assert.equal(recapDisponible('2026-12-03'), true)
  assert.equal(recapDisponible('2026-12-04'), false)
})

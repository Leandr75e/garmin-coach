import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  arsenal, BRANCHES, COSMETIQUES, ligneAchat, ligneStyle, ligneTalent, ligneUsage, POUVOIRS, prixCosmetique, prixPouvoir,
  prixReinitialiser, raisonTalent, verrouille, type Cosmetique, type Emplacement, type EtatArsenal, type IdPouvoir,
} from '../lib/arsenal'
import { aujourdhui } from '../lib/dates'
import { RARETES } from '../lib/gamification'
import type { Donnees, SuiviVie } from '../lib/types'
import { pouvoirActif } from '../lib/vie'
import { vibrer } from '../lib/vibrer'
import { Fiche } from './Fiche'

/** Ouvrir l'Arsenal ou les coffres depuis n'importe où */
export type OngletArsenal = 'pouvoirs' | 'talents' | 'style'
export const EVENEMENT_ARSENAL = 'garmin-coach-arsenal'
export const EVENEMENT_COFFRES = 'garmin-coach-coffres'
export const ouvrirArsenal = (o: OngletArsenal = 'pouvoirs') => window.dispatchEvent(new CustomEvent(EVENEMENT_ARSENAL, { detail: o }))
export const ouvrirCoffres = () => window.dispatchEvent(new Event(EVENEMENT_COFFRES))

const OR = '#e6c178'
const pieces = (n: number) => `${n.toLocaleString('fr-FR')}`

/** Un bouton qui demande confirmation (2e appui) avant de dépenser */
function Confirmer({ texte, confirmer, faire, couleur = OR, desactive, plein }: {
  texte: ReactNode; confirmer: ReactNode; faire: () => void; couleur?: string; desactive?: boolean; plein?: boolean
}) {
  const [arme, setArme] = useState(false)
  useEffect(() => { if (!arme) return; const t = setTimeout(() => setArme(false), 3000); return () => clearTimeout(t) }, [arme])
  return (
    <motion.button whileTap={{ scale: 0.92 }} disabled={desactive}
      onClick={(e) => { e.stopPropagation(); if (arme) { setArme(false); faire() } else { vibrer(6); setArme(true) } }}
      style={{ padding: plein ? '12px 14px' : '6px 11px', width: plein ? '100%' : undefined, borderRadius: 99, fontSize: plein ? 15 : 12.5, fontWeight: 600, whiteSpace: 'nowrap',
        opacity: desactive ? 0.4 : 1, transition: 'background .2s, color .2s',
        background: arme ? couleur : `color-mix(in srgb, ${couleur} 14%, transparent)`, color: arme ? '#0b0c0f' : couleur,
        border: `1px solid color-mix(in srgb, ${couleur} 45%, transparent)` }}>
      {arme ? confirmer : texte}
    </motion.button>
  )
}

/** Sur le Profil : un aperçu (pièces, coffres, pouvoirs, points) qui ouvre l'Arsenal */
export function ArsenalApercu({ d }: { d: Donnees }) {
  const a = useMemo(() => arsenal(d), [d])
  const nbPouvoirs = Object.values(a.stock).reduce((x, y) => x + y, 0)
  const cases: [string, number, string, boolean][] = [
    ['🪙', a.pieces, 'pièces', false],
    ['🎁', a.aOuvrir.length, a.aOuvrir.length > 1 ? 'coffres' : 'coffre', a.aOuvrir.length > 0],
    ['⚡', nbPouvoirs, nbPouvoirs > 1 ? 'pouvoirs' : 'pouvoir', false],
    ['🌳', a.points, a.points > 1 ? 'points' : 'point', a.points > 0],
  ]
  return (
    <motion.button className="card" whileTap={{ scale: 0.98 }} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      onClick={() => { vibrer(8); ouvrirArsenal(a.points > 0 && !a.aOuvrir.length ? 'talents' : 'pouvoirs') }}
      style={{ display: 'block', width: '100%', textAlign: 'left', marginTop: 10, padding: '12px 14px' }}>
      <div className="row">
        <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: '.18em', color: 'var(--muted)' }}>ARSENAL</span>
        <span className="small muted">Pouvoirs · Talents · Style ›</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginTop: 10, textAlign: 'center' }}>
        {cases.map(([e, v, l, chaud]) => (
          <div key={l} style={{ position: 'relative' }}>
            <div style={{ fontWeight: 600, fontSize: 18, color: chaud ? OR : undefined }}>
              <motion.span style={{ display: 'inline-block' }} animate={chaud ? { rotate: [0, -10, 10, -6, 0] } : undefined} transition={{ repeat: Infinity, repeatDelay: 2.2, duration: 0.6 }}>{e}</motion.span> {pieces(v)}
            </div>
            <div className="small muted">{l}</div>
            {chaud && <span className="pulse" style={{ position: 'absolute', top: 0, right: '14%', width: 7, height: 7, borderRadius: 9, background: OR }} />}
          </div>
        ))}
      </div>
    </motion.button>
  )
}

/** L'Arsenal : pouvoirs, arbre de talents, style. Les coffres s'ouvrent depuis la bannière du haut. */
export function FicheArsenal({ d, onglet, setOnglet, fermer, sauver }: {
  d: Donnees; onglet: OngletArsenal | null; setOnglet: (o: OngletArsenal) => void; fermer: () => void; sauver: (s: SuiviVie) => Promise<void>
}) {
  const a = useMemo(() => arsenal(d), [d])
  return (
    <Fiche ouverte={!!onglet} fermer={fermer} titre="Arsenal" glisser={false}>
      <div className="row" style={{ marginTop: -4 }}>
        <div>
          <div style={{ fontSize: 26, fontWeight: 250, color: OR }}>🪙 {pieces(a.pieces)}</div>
          <div className="small muted">1 pièce pour 10 XP gagnés</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: a.points > 0 ? '#3ddc97' : undefined }}>🌳 {a.points} point{a.points > 1 ? 's' : ''}</div>
          <div className="small muted">niveau {a.niveau}</div>
        </div>
      </div>

      {a.aOuvrir.length > 0 && (
        <motion.button whileTap={{ scale: 0.97 }} onClick={() => { vibrer([10, 30, 10]); ouvrirCoffres() }}
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="coffre-banniere"
          style={{ display: 'flex', alignItems: 'center', gap: 14, width: '100%', marginTop: 14, padding: '12px 14px', borderRadius: 18, textAlign: 'left',
            background: 'linear-gradient(120deg, #e6c17826, #9888f01a)', border: '1px solid #e6c17866' }}>
          <motion.span animate={{ rotate: [0, -9, 9, -5, 0], scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, repeatDelay: 1.4, duration: 0.7 }} style={{ fontSize: 34 }}>🎁</motion.span>
          <span style={{ flex: 1 }}>
            <span style={{ display: 'block', fontWeight: 600 }}>{a.aOuvrir.length} coffre{a.aOuvrir.length > 1 ? 's' : ''} à ouvrir</span>
            <span className="small muted">{a.aOuvrir[0].source}{a.aOuvrir.length > 1 ? ` et ${a.aOuvrir.length - 1} autre${a.aOuvrir.length > 2 ? 's' : ''}` : ''}</span>
          </span>
          <span className="chip on" style={{ background: OR, borderColor: OR, color: '#0b0c0f', fontWeight: 700 }}>Ouvrir</span>
        </motion.button>
      )}

      <div className="seg" style={{ display: 'flex', margin: '16px 0 14px' }}>
        {([['pouvoirs', '⚡ Pouvoirs'], ['talents', '🌳 Talents'], ['style', '🎨 Style']] as const).map(([v, nom]) => (
          <button key={v} className={onglet === v ? 'on' : ''} style={{ flex: 1, padding: '8px 6px' }} onClick={() => { vibrer(6); setOnglet(v) }}>{nom}</button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={onglet} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.16 }}>
          {onglet === 'pouvoirs' && <Pouvoirs d={d} a={a} sauver={sauver} />}
          {onglet === 'talents' && <Talents d={d} a={a} sauver={sauver} />}
          {onglet === 'style' && <Style d={d} a={a} sauver={sauver} />}
        </motion.div>
      </AnimatePresence>
    </Fiche>
  )
}

// ------------------------------------------------------------------ ⚡ Pouvoirs
function Pouvoirs({ d, a, sauver }: { d: Donnees; a: EtatArsenal; sauver: (s: SuiviVie) => Promise<void> }) {
  const jour = aujourdhui()
  const acheter = async (id: IdPouvoir, prix: number) => { vibrer([10, 30, 10]); await sauver(ligneAchat(`pv:${id}`, prix)) }
  const activer = async (id: IdPouvoir) => { vibrer([20, 40, 20]); await sauver(ligneUsage(d, id)) }
  return (
    <div>
      {POUVOIRS.map((p, i) => {
        const n = a.stock[p.id], actif = p.quand === 'jour' && pouvoirActif(d, jour, p.id), prix = prixPouvoir(d, p.id)
        return (
          <div key={p.id} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '11px 0', borderTop: i ? '1px solid var(--line)' : 'none' }}>
            <div style={{ position: 'relative', width: 46, height: 46, flex: 'none', borderRadius: 14, display: 'grid', placeItems: 'center', fontSize: 22,
              background: `radial-gradient(circle at 30% 25%, color-mix(in srgb, ${p.couleur} 40%, transparent), color-mix(in srgb, ${p.couleur} 10%, #0b0c0f))`,
              border: `1px solid color-mix(in srgb, ${p.couleur} ${n ? 60 : 25}%, transparent)`, boxShadow: actif ? `0 0 18px ${p.couleur}88` : 'none' }}>
              {p.emoji}
              {n > 0 && <span style={{ position: 'absolute', right: -5, bottom: -5, minWidth: 20, height: 20, padding: '0 5px', borderRadius: 99, fontSize: 11, fontWeight: 700,
                display: 'grid', placeItems: 'center', background: p.couleur, color: '#0b0c0f', border: '2px solid #0b0c0f' }}>{n}</span>}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 14.5 }}>{p.nom}{actif && <span style={{ color: p.couleur, fontSize: 12, marginLeft: 6 }}>● actif aujourd'hui</span>}</div>
              <div className="small muted" style={{ fontSize: 12, lineHeight: 1.35 }}>{p.desc}{p.quand === 'roulette' ? ' S\'utilise depuis la roulette.' : ''}</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end', flex: 'none' }}>
              {p.quand === 'jour' && n > 0 && !actif && <Confirmer texte="Activer" confirmer="Confirmer" couleur={p.couleur} faire={() => activer(p.id)} />}
              <Confirmer texte={`🪙 ${prix}`} confirmer={`Acheter · ${prix}`} desactive={a.pieces < prix} faire={() => acheter(p.id, prix)} />
            </div>
          </div>
        )
      })}
      <p className="small muted" style={{ margin: '10px 0 0', fontSize: 12 }}>Le prix d'un pouvoir monte à chaque achat dans la semaine. Les coffres en donnent aussi.</p>
    </div>
  )
}

// ------------------------------------------------------------------ 🌳 Talents
function Talents({ d, a, sauver }: { d: Donnees; a: EtatArsenal; sauver: (s: SuiviVie) => Promise<void> }) {
  const [choisi, setChoisi] = useState<[number, number] | null>(null)
  const prixReset = prixReinitialiser(d)
  const depenses = Object.values(a.rangs).reduce((x, y) => x + y, 0)
  const b = choisi ? BRANCHES[choisi[0]] : null, t = b && choisi ? b.talents[choisi[1]] : null
  const raison = b && choisi ? raisonTalent(a, b, choisi[1]) : null
  const apprendre = async () => {
    if (!t || raison) return
    vibrer([20, 50, 20, 50, 60])
    await sauver(ligneTalent(t.id, a.rangs[t.id] + 1))
  }
  const reinitialiser = async () => {
    vibrer([10, 30, 10])
    await sauver(ligneAchat('reinitialiser', prixReset))
    for (const id of Object.keys(a.rangs)) if (a.rangs[id]) await sauver(ligneTalent(id, 0))
  }
  return (
    <div>
      <div className="row" style={{ marginBottom: 12 }}>
        <span className="small">{a.points > 0 ? <><strong style={{ color: '#3ddc97' }}>{a.points}</strong> point{a.points > 1 ? 's' : ''} à placer</> : <span className="muted">1 point à chaque niveau</span>}</span>
        {depenses > 0 && <Confirmer texte={`Réinitialiser · 🪙 ${prixReset}`} confirmer="Tout reprendre ?" couleur="#f0697a" desactive={a.pieces < prixReset} faire={reinitialiser} />}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
        {BRANCHES.map((br, ib) => {
          const pts = br.talents.reduce((x, y) => x + a.rangs[y.id], 0)
          return (
            <div key={br.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: br.couleur, letterSpacing: '.04em' }}>{br.emoji} {br.nom}</div>
              <div className="small muted" style={{ fontSize: 10.5, marginBottom: 8 }}>{pts} pt{pts > 1 ? 's' : ''}</div>
              {br.talents.map((ta, i) => {
                const r = a.rangs[ta.id], bloque = verrouille(a, br, i), dispo = !raisonTalent(a, br, i)
                const sel = choisi?.[0] === ib && choisi?.[1] === i
                const lienActif = i > 0 && a.rangs[br.talents[i - 1].id] > 0
                return (
                  <div key={ta.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    {i > 0 && <div style={{ width: 2, height: 14, borderRadius: 2, background: lienActif ? br.couleur : 'var(--line-2)', opacity: lienActif ? 0.8 : 1 }} />}
                    <motion.button whileTap={{ scale: 0.9 }} onClick={() => { vibrer(6); setChoisi(sel ? null : [ib, i]) }}
                      animate={dispo ? { boxShadow: [`0 0 0px ${br.couleur}00`, `0 0 16px ${br.couleur}99`, `0 0 0px ${br.couleur}00`] } : { boxShadow: r ? `0 0 14px ${br.couleur}66` : '0 0 0 #0000' }}
                      transition={dispo ? { repeat: Infinity, duration: 1.8 } : undefined}
                      style={{ width: 52, height: 52, borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 22, position: 'relative',
                        background: r ? `radial-gradient(circle at 35% 30%, color-mix(in srgb, ${br.couleur} 70%, #fff), color-mix(in srgb, ${br.couleur} 35%, #0b0c0f))` : 'var(--card-2)',
                        border: `2px solid ${sel ? '#fff' : r || dispo ? br.couleur : 'var(--line-2)'}`, filter: bloque ? 'grayscale(1) opacity(.45)' : 'none' }}>
                      {ta.emoji}
                      {bloque && <span style={{ position: 'absolute', bottom: -3, right: -3, fontSize: 11 }}>🔒</span>}
                    </motion.button>
                    <div style={{ display: 'flex', gap: 3, margin: '5px 0 2px' }}>
                      {Array.from({ length: ta.max }, (_, k) => <span key={k} style={{ width: 6, height: 6, borderRadius: 9, background: k < r ? br.couleur : 'var(--line-2)' }} />)}
                    </div>
                    <div style={{ fontSize: 10.5, textAlign: 'center', lineHeight: 1.2, minHeight: 26, color: r ? 'var(--text)' : 'var(--muted)', maxWidth: 96 }}>{ta.nom}</div>
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
      <AnimatePresence mode="wait">
        {t && b ? (
          <motion.div key={t.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }}
            style={{ marginTop: 14, padding: 14, borderRadius: 18, background: `linear-gradient(150deg, color-mix(in srgb, ${b.couleur} 14%, transparent), transparent 70%)`, border: `1px solid color-mix(in srgb, ${b.couleur} 35%, transparent)` }}>
            <div className="row">
              <div style={{ fontWeight: 600, fontSize: 16 }}>{t.emoji} {t.nom}</div>
              <span className="small" style={{ color: b.couleur, fontWeight: 600 }}>Rang {a.rangs[t.id]}/{t.max}</span>
            </div>
            {a.rangs[t.id] > 0 && <div className="small" style={{ marginTop: 6 }}><span className="muted">Actuel · </span>{t.effet(a.rangs[t.id])}</div>}
            {a.rangs[t.id] < t.max && <div className="small" style={{ marginTop: 4 }}><span className="muted">{a.rangs[t.id] ? 'Rang suivant · ' : 'Effet · '}</span>{t.effet(a.rangs[t.id] + 1)}</div>}
            {a.rangs[t.id] < t.max && (
              <button className="btn" disabled={!!raison} onClick={apprendre} style={{ marginTop: 12, padding: 12, background: raison ? undefined : b.couleur, color: raison ? undefined : '#0b0c0f' }}>
                {raison ?? 'Apprendre · 1 point'}
              </button>
            )}
          </motion.div>
        ) : (
          <motion.p key="aide" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="small muted" style={{ margin: '14px 0 0', textAlign: 'center' }}>
            Touche un talent pour voir ce qu'il fait. Chaque branche se débloque de haut en bas.
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  )
}

// ------------------------------------------------------------------ 🎨 Style
const SLOTS: [Emplacement, string][] = [['theme', 'Thèmes'], ['cadre', 'Cadres'], ['titre', 'Titres']]
function Apercu({ c }: { c: Cosmetique }) {
  if (c.slot === 'theme') {
    const [h1, h2] = c.halos ?? ['#3a2f8f', '#0f6b5a'], [c1, c2, c3] = c.couronne ?? ['#e6c178', '#f0a35e', '#9888f0']
    return (
      <div className={c.anime ? 'prisme' : undefined} style={{ width: 46, height: 46, borderRadius: 99, position: 'relative', overflow: 'hidden',
        background: `radial-gradient(circle at 25% 20%, ${h1}, transparent 70%), radial-gradient(circle at 80% 85%, ${h2}, transparent 70%), #050608` }}>
        <div style={{ position: 'absolute', inset: 9, borderRadius: 99, background: `conic-gradient(from 200deg, transparent, ${c1}, ${c2} 16%, transparent 42%, transparent 62%, ${c3} 82%, transparent)`, filter: 'blur(3px)' }} />
      </div>
    )
  }
  if (c.slot === 'cadre') {
    return (
      <div className={c.anime ? 'prisme' : undefined} style={{ width: 46, height: 46, borderRadius: 99, display: 'grid', placeItems: 'center',
        border: `4px solid ${c.couleur}`, boxShadow: `0 0 14px ${c.couleur}77, inset 0 0 10px ${c.couleur}44`, fontSize: 13, fontWeight: 300 }}>7</div>
    )
  }
  const coul = RARETES[c.rarete].couleur
  return <div className={c.rarete === 'mythique' ? 'mythique-texte' : undefined} style={{ minHeight: 46, display: 'grid', placeItems: 'center', fontSize: 12.5, fontWeight: 600, lineHeight: 1.2, color: c.id === 'titre-niveau' ? 'var(--muted)' : coul, padding: '0 2px' }}>
    {c.id === 'titre-niveau' ? '—' : `« ${c.nom} »`}
  </div>
}
function Style({ d, a, sauver }: { d: Donnees; a: EtatArsenal; sauver: (s: SuiviVie) => Promise<void> }) {
  const [slot, setSlot] = useState<Emplacement>('theme')
  const porte = a.style[slot]
  const porter = async (c: Cosmetique) => { vibrer(10); await sauver(ligneStyle(slot, c.id)) }
  const acheter = async (c: Cosmetique, prix: number) => { vibrer([20, 50, 20]); await sauver(ligneAchat(`co:${c.id}`, prix)); await sauver(ligneStyle(c.slot, c.id)) }
  const liste = COSMETIQUES.filter((c) => c.slot === slot)
  return (
    <div>
      <div className="chips" style={{ marginBottom: 12 }}>
        {SLOTS.map(([s, nom]) => <button key={s} className={`chip${slot === s ? ' on' : ''}`} onClick={() => { vibrer(6); setSlot(s) }}>{nom}</button>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        {liste.map((c) => {
          const a_ = a.style.possedes.has(c.id), sur = porte.id === c.id, prix = prixCosmetique(d, c), r = RARETES[c.rarete]
          return (
            <motion.div key={c.id} whileTap={a_ ? { scale: 0.95 } : undefined} onClick={() => { if (a_ && !sur) porter(c) }}
              style={{ padding: '10px 6px', borderRadius: 16, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, cursor: a_ ? 'pointer' : 'default',
                background: sur ? `linear-gradient(165deg, color-mix(in srgb, ${r.couleur} 18%, var(--card)), var(--card) 75%)` : 'var(--card)',
                border: `1px solid ${sur ? r.couleur : a_ ? `color-mix(in srgb, ${r.couleur} 35%, transparent)` : 'var(--line)'}` }}>
              <div style={{ filter: a_ || prix != null ? 'none' : 'grayscale(.6) opacity(.6)' }}><Apercu c={c} /></div>
              <div style={{ fontSize: 12, fontWeight: 600, lineHeight: 1.2 }}>{c.slot === 'titre' && c.id !== 'titre-niveau' ? r.nom : c.nom}</div>
              {c.slot !== 'titre' && <div style={{ fontSize: 10, color: r.couleur, fontWeight: 600, marginTop: -4 }}>{r.nom}</div>}
              {sur ? <span style={{ fontSize: 11.5, fontWeight: 700, color: r.couleur }}>✓ Porté</span>
                : a_ ? <span className="small muted" style={{ fontSize: 11.5 }}>Porter</span>
                : prix == null ? <span className="small muted" style={{ fontSize: 11 }}>🎁 Coffres</span>
                : <Confirmer texte={`🪙 ${prix}`} confirmer="Acheter ?" desactive={a.pieces < prix} faire={() => acheter(c, prix)} />}
            </motion.div>
          )
        })}
      </div>
      <p className="small muted" style={{ margin: '12px 0 0', fontSize: 12 }}>Les styles Légendaires et Mythiques ne s'obtiennent que dans les coffres.</p>
    </div>
  )
}

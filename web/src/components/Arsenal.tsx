import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  achatsRecompenses, arsenal, BRANCHES, catalogue, COSMETIQUES, GAMMES, ligneAchat, ligneAchatRecompense, ligneStyle, ligneTalent, ligneUsage,
  nomTheme, nouvelleRecompense, POUVOIRS, prixCosmetique, prixEveil, prixPouvoir, prixRecompense, prixReinitialiser, raisonTalent, recompenses, verrouille,
  type Cosmetique, type Emplacement, type EtatArsenal, type Gamme, type IdPouvoir,
} from '../lib/arsenal'
import { aujourdhui, dateCourte } from '../lib/dates'
import { RARETES } from '../lib/gamification'
import type { Donnees, ObjectifVie, SuiviVie } from '../lib/types'
import { pouvoirActif } from '../lib/vie'
import { vibrer } from '../lib/vibrer'
import { Fiche } from './Fiche'

/** Ouvrir l'Arsenal ou les coffres depuis n'importe où */
export type OngletArsenal = 'boutique' | 'pouvoirs' | 'talents' | 'style'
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
      onClick={() => { vibrer(8); ouvrirArsenal(a.points > 0 && !a.aOuvrir.length ? 'talents' : 'boutique') }}
      style={{ display: 'block', width: '100%', textAlign: 'left', marginTop: 10, padding: '12px 14px' }}>
      <div className="row">
        <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: '.18em', color: 'var(--muted)' }}>ARSENAL</span>
        <span className="small muted">Boutique · Pouvoirs · Talents · Style ›</span>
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
export function FicheArsenal({ d, onglet, setOnglet, fermer, sauver, sauverObjectif }: {
  d: Donnees; onglet: OngletArsenal | null; setOnglet: (o: OngletArsenal) => void; fermer: () => void
  sauver: (s: SuiviVie) => Promise<void>; sauverObjectif: (o: ObjectifVie) => Promise<void>
}) {
  const a = useMemo(() => arsenal(d), [d])
  return (
    <Fiche ouverte={!!onglet} fermer={fermer} titre="Arsenal">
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
        {([['boutique', '🛍️', 'Boutique'], ['pouvoirs', '⚡', 'Pouvoirs'], ['talents', '🌳', 'Talents'], ['style', '🎨', 'Style']] as const).map(([v, e, nom]) => (
          <button key={v} className={onglet === v ? 'on' : ''} style={{ flex: 1, padding: '6px 2px', fontSize: 12, lineHeight: 1.25 }} onClick={() => { vibrer(6); setOnglet(v) }}>
            <span style={{ display: 'block', fontSize: 16 }}>{e}</span>{nom}
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={onglet} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.16 }}>
          {onglet === 'boutique' && <Boutique d={d} a={a} sauver={sauver} sauverObjectif={sauverObjectif} />}
          {onglet === 'pouvoirs' && <Pouvoirs d={d} a={a} sauver={sauver} />}
          {onglet === 'talents' && <Talents d={d} a={a} sauver={sauver} />}
          {onglet === 'style' && <Style d={d} a={a} sauver={sauver} />}
        </motion.div>
      </AnimatePresence>
    </Fiche>
  )
}

// ------------------------------------------------------------------ 🛍️ Boutique : tes vraies récompenses
const Intitule = ({ children }: { children: ReactNode }) => (
  <div className="small muted" style={{ margin: '18px 0 4px', letterSpacing: '.12em', fontSize: 11 }}>{children}</div>
)

/** Une récompense à acheter (la tienne ou celle du catalogue) */
function LigneRecompense({ d, a, o, premiere, achats, offrir, retirer }: {
  d: Donnees; a: EtatArsenal; o: ObjectifVie; premiere: boolean; achats: SuiviVie[]
  offrir: (o: ObjectifVie, p: number) => void; retirer?: (o: ObjectifVie) => void
}) {
  const p = prixRecompense(d, o), manque = Math.max(0, p - a.pieces)
  const miens = achats.filter((h) => h.objectif_id === `rc:${o.id}`)
  return (
    <div style={{ padding: '11px 0', borderTop: premiere ? 'none' : '1px solid var(--line)' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <div style={{ width: 46, height: 46, flex: 'none', borderRadius: 14, display: 'grid', placeItems: 'center', fontSize: 24, background: 'var(--card-2)', border: '1px solid var(--line)' }}>{o.emoji}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: 14.5 }}>{o.titre}</div>
          <div className="small muted" style={{ fontSize: 12 }}>
            {miens.length ? `Offerte ${miens.length} fois · dernière le ${dateCourte(miens[0].jour)}` : manque ? `Encore ${manque} 🪙` : 'Tu peux te l\'offrir'}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flex: 'none' }}>
          <Confirmer texte={`🪙 ${p}`} confirmer="Me l'offrir" couleur="#3ddc97" desactive={!!manque} faire={() => offrir(o, p)} />
          {retirer && <Confirmer texte="✕" confirmer="Retirer" couleur="#7c828d" faire={() => retirer(o)} />}
        </div>
      </div>
      {manque > 0 && <div style={{ height: 3, borderRadius: 3, background: 'var(--line)', marginTop: 9, marginLeft: 58, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${Math.min(100, (a.pieces / p) * 100)}%`, background: OR, borderRadius: 3 }} />
      </div>}
    </div>
  )
}

function Boutique({ d, a, sauver, sauverObjectif }: { d: Donnees; a: EtatArsenal; sauver: (s: SuiviVie) => Promise<void>; sauverObjectif: (o: ObjectifVie) => Promise<void> }) {
  const liste = recompenses(d)
  const historique = achatsRecompenses(d)
  const [gamme, setGamme] = useState<Gamme>('petit')
  const haut = useRef<HTMLParagraphElement>(null)
  const [ajout, setAjout] = useState(false)
  const [fete, setFete] = useState<string | null>(null)
  const [emoji, setEmoji] = useState('🎁'), [titre, setTitre] = useState(''), [prix, setPrix] = useState(150)
  const offrir = async (o: ObjectifVie, p: number) => {
    vibrer([20, 60, 20, 60, 120])
    await sauver(ligneAchatRecompense(o, p))
    setFete(`${o.emoji} ${o.titre}`); setTimeout(() => setFete(null), 3500)
    haut.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  const ajouter = async () => {
    if (!titre.trim()) return
    vibrer([10, 30, 10])
    await sauverObjectif(nouvelleRecompense(emoji, titre, prix))
    setAjout(false); setTitre(''); setEmoji('🎁'); setPrix(150)
  }
  const retirer = async (o: ObjectifVie) => { vibrer(8); await sauverObjectif({ ...o, archive: 1 }) }
  return (
    <div>
      <p ref={haut} className="small muted" style={{ marginTop: 0 }}>De vraies récompenses à t'offrir avec tes pièces. Repère : une bonne journée rapporte environ 15 🪙.</p>
      <AnimatePresence>
        {fete && (
          <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
            style={{ padding: '12px 14px', marginBottom: 10, borderRadius: 16, textAlign: 'center', fontWeight: 600, background: 'linear-gradient(120deg, #3ddc9726, #e6c17826)', border: '1px solid #3ddc9766' }}>
            🎉 Tu l'as mérité. Profite bien : {fete} !
          </motion.div>
        )}
      </AnimatePresence>

      {/* Les tiennes d'abord */}
      {liste.length > 0 && <Intitule>LES TIENNES</Intitule>}
      {liste.map((o, i) => <LigneRecompense key={o.id} d={d} a={a} o={o} premiere={!i} achats={historique} offrir={offrir} retirer={retirer} />)}
      {ajout ? (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} style={{ marginTop: 12, padding: 14, borderRadius: 18, background: 'var(--card)', border: '1px solid var(--line-2)' }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="field" value={emoji} onChange={(e) => setEmoji([...e.target.value].slice(-2).join(''))} style={{ width: 54, textAlign: 'center', fontSize: 20 }} aria-label="Emoji" />
            <input className="field" value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Ta récompense" style={{ flex: 1 }} />
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <span className="small muted">Prix</span>
            <strong style={{ color: OR }}>🪙 {prix}</strong>
          </div>
          <input type="range" min={20} max={3000} step={10} value={prix} onChange={(e) => setPrix(+e.target.value)} style={{ width: '100%', accentColor: OR }} />
          <div className="small muted" style={{ fontSize: 11.5 }}>≈ {Math.max(1, Math.round(prix / 15))} jour{prix / 15 >= 1.5 ? 's' : ''} de bonnes missions</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button className="btn" style={{ flex: 2, padding: 12 }} disabled={!titre.trim()} onClick={ajouter}>Ajouter</button>
            <button className="btn ghost" style={{ flex: 1, padding: 12 }} onClick={() => setAjout(false)}>Annuler</button>
          </div>
        </motion.div>
      ) : (
        <button className="btn ghost" style={{ marginTop: liste.length ? 8 : 0, padding: 12 }} onClick={() => { vibrer(6); setAjout(true) }}>＋ Créer ma propre récompense</button>
      )}

      {/* Le catalogue */}
      <Intitule>LE CATALOGUE</Intitule>
      <div className="seg" style={{ display: 'flex', margin: '6px 0 4px' }}>
        {GAMMES.map((g) => (
          <button key={g.id} className={gamme === g.id ? 'on' : ''} style={{ flex: 1, padding: '7px 2px', fontSize: 12, whiteSpace: 'nowrap' }} onClick={() => { vibrer(6); setGamme(g.id) }}>{g.nom}</button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={gamme} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.15 }}>
          {catalogue(gamme).map((o, i) => <LigneRecompense key={o.id} d={d} a={a} o={o} premiere={!i} achats={historique} offrir={offrir} />)}
        </motion.div>
      </AnimatePresence>

      {historique.length > 0 && (
        <>
          <Intitule>DÉJÀ OFFERTES</Intitule>
          {historique.slice(0, 5).map((h) => (
            <div key={h.id} className="row small" style={{ padding: '5px 0' }}>
              <span>{h.note}</span><span className="muted">{dateCourte(h.jour)} · 🪙 {h.valeur}</span>
            </div>
          ))}
        </>
      )}
    </div>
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
  // L'arbre est haut : le détail du talent touché vient sous les yeux dès qu'il apparaît
  const montrer = useCallback((el: HTMLDivElement | null) => { if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 80) }, [])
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
                    {i > 0 && <div style={{ width: 2, height: 10, borderRadius: 2, background: lienActif ? br.couleur : 'var(--line-2)', opacity: lienActif ? 0.8 : 1 }} />}
                    <motion.button whileTap={{ scale: 0.9 }} onClick={() => { vibrer(6); setChoisi(sel ? null : [ib, i]) }}
                      animate={dispo ? { boxShadow: [`0 0 0px ${br.couleur}00`, `0 0 16px ${br.couleur}99`, `0 0 0px ${br.couleur}00`] } : { boxShadow: r ? `0 0 14px ${br.couleur}66` : '0 0 0 #0000' }}
                      transition={dispo ? { repeat: Infinity, duration: 1.8 } : undefined}
                      style={{ width: 48, height: 48, borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 21, position: 'relative',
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
          <motion.div ref={montrer} key={t.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }}
            style={{ marginTop: 14, padding: 14, scrollMarginBottom: 16, borderRadius: 18, background: `linear-gradient(150deg, color-mix(in srgb, ${b.couleur} 14%, transparent), transparent 70%)`, border: `1px solid color-mix(in srgb, ${b.couleur} 35%, transparent)` }}>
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
            Touche un talent pour voir ce qu'il fait. Chaque branche se débloque de haut en bas, et un talent agit à partir du jour où tu l'apprends.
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
    // Une mini-app dans le thème : son fond, son décor, sa typo de titre, une carte et un bouton
    const [h1, h2] = c.halos ?? ['#3a2f8f', '#0f6b5a'], t = nomTheme(c)
    return (
      <div className="apercu-theme" data-theme={t}>
        <div className={`mini-halo${c.anime ? ' prisme' : ''}`} style={{ left: -24, top: -26, background: h1 }} />
        <div className="mini-halo" style={{ right: -26, bottom: -30, background: h2 }} />
        <div className="decor" data-theme={t} />
        <div className="page-title mini-titre">Aa</div>
        <div className="mini-carte" />
        <div className="mini-btn" />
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
      <p className="small muted" style={{ margin: '0 0 12px', fontSize: 12.5 }}>
        {slot === 'theme' ? 'Change toute l\'identité de l\'app : couleurs, fond, verre des cartes, arrondis, typo des titres et un décor animé.'
          : slot === 'cadre' ? 'Entoure ton niveau dans le Profil, avec sa couronne lumineuse.'
          : 'Remplace ton grade sous ton niveau, dans le Profil.'}
      </p>
      {slot === 'theme' && (() => {
        // ✦ Éveil du thème porté : des effets en plus, pour toujours (un achat par thème)
        const t = a.style.theme, ev = a.style.eveilles.has(t.id), prix = prixEveil(d, t), coul = t.accent?.[0] ?? '#3ddc97'
        return (
          <div className="card" style={{ marginBottom: 12, padding: 14, position: 'relative', overflow: 'hidden',
            background: `linear-gradient(135deg, color-mix(in srgb, ${coul} ${ev ? 20 : 10}%, transparent), transparent 60%), var(--card)`,
            borderColor: `color-mix(in srgb, ${coul} ${ev ? 60 : 30}%, transparent)` }}>
            <div className="row" style={{ alignItems: 'center' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, color: coul }}>✦ Éveil · {t.nom}</div>
                <div className="small muted" style={{ fontSize: 12, marginTop: 2, lineHeight: 1.35 }}>
                  {ev ? 'Ton thème est éveillé : titres lumineux, décor plus intense, étincelles et onglets qui brillent.'
                    : 'Pour le thème que tu portes : titres lumineux, décor plus intense, étincelles et onglets qui brillent. Pour toujours.'}
                </div>
              </div>
              {ev ? <span style={{ flex: 'none', fontWeight: 700, color: coul, fontSize: 13 }}>✓ Éveillé</span>
                : <span style={{ flex: 'none' }}><Confirmer texte={`🪙 ${prix}`} confirmer="Éveiller ?" couleur={coul} desactive={a.pieces < prix}
                    faire={async () => { vibrer([20, 50, 20, 50, 40]); await sauver(ligneAchat(`ev:${t.id}`, prix)) }} /></span>}
            </div>
          </div>
        )
      })()}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        {liste.map((c) => {
          const a_ = a.style.possedes.has(c.id), sur = porte.id === c.id, prix = prixCosmetique(d, c), r = RARETES[c.rarete]
          return (
            <motion.div key={c.id} whileTap={a_ ? { scale: 0.95 } : undefined} onClick={() => { if (a_ && !sur) porter(c) }}
              style={{ padding: '10px 6px', borderRadius: 16, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, cursor: a_ ? 'pointer' : 'default',
                background: sur ? `linear-gradient(165deg, color-mix(in srgb, ${r.couleur} 18%, var(--card)), var(--card) 75%)` : 'var(--card)',
                border: `1px solid ${sur ? r.couleur : a_ ? `color-mix(in srgb, ${r.couleur} 35%, transparent)` : 'var(--line)'}` }}>
              <div style={{ filter: a_ || prix != null ? 'none' : 'grayscale(.6) opacity(.6)' }}><Apercu c={c} /></div>
              <div style={{ fontSize: 12, fontWeight: 600, lineHeight: 1.2 }}>{c.slot === 'titre' && c.id !== 'titre-niveau' ? r.nom : c.nom}{a.style.eveilles.has(c.id) && <span style={{ color: c.accent?.[0] }}> ✦</span>}</div>
              {c.slot !== 'titre' && <div style={{ fontSize: 10, color: r.couleur, fontWeight: 600, marginTop: -4 }}>{r.nom}</div>}
              {sur ? <span style={{ fontSize: 11.5, fontWeight: 700, color: r.couleur }}>✓ Porté</span>
                : a_ ? <span className="small muted" style={{ fontSize: 11.5 }}>Porter</span>
                : c.deblocage ? <span className="small muted" style={{ fontSize: 11 }}>🔒 {c.deblocage.texte}</span>
                : prix == null ? <span className="small muted" style={{ fontSize: 11 }}>🎁 Coffres</span>
                : <Confirmer texte={`🪙 ${prix}`} confirmer="Acheter ?" desactive={a.pieces < prix} faire={() => acheter(c, prix)} />}
            </motion.div>
          )
        })}
      </div>
      <p className="small muted" style={{ margin: '12px 0 0', fontSize: 12 }}>🎁 Légendaires et Mythiques : seulement dans les coffres. 🔒 À débloquer : succès cachés (Profil › Badges), niveau, collections.</p>
    </div>
  )
}

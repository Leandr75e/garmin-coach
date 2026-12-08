import { useCallback, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { BRANCHES, ligneAchat, ligneTalent, prixReinitialiser, raisonTalent, verrouille, type EtatArsenal } from '../../lib/arsenal'
import type { Donnees, SuiviVie } from '../../lib/types'
import { vibrer } from '../../lib/vibrer'
import { Confirmer } from './Confirmer'

// ------------------------------------------------------------------ 🌳 Talents
export function Talents({ d, a, sauver }: { d: Donnees; a: EtatArsenal; sauver: (s: SuiviVie) => Promise<void> }) {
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

import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { aujourdhui } from '../lib/dates'
import type { Donnees, ObjectifVie, SuiviVie } from '../lib/types'
import { actifs, AUTO, CATEGORIES, fait, idSuivi, serie } from '../lib/vie'
import { vibrer } from '../lib/vibrer'

/** La liste des habitudes du jour, à cocher (les "auto" se valident toutes seules) */
export function HabitudesDuJour({ d, sauver, compact, modifier }: {
  d: Donnees; sauver: (s: SuiviVie) => Promise<void>; compact?: boolean; modifier?: (o: ObjectifVie) => void
}) {
  const jour = aujourdhui()
  const liste = actifs(d, 'habitude')
  const [bonus, setBonus] = useState<string | null>(null)
  if (!liste.length) return null
  const basculer = async (o: ObjectifVie) => {
    const deja = fait(d, o, jour)
    if (!deja) { vibrer([10, 30, 10]); setBonus(o.id); setTimeout(() => setBonus(null), 900) } else vibrer(6)
    await sauver({ id: idSuivi(o.id, jour), objectif_id: o.id, jour, valeur: deja ? 0 : 1, note: null })
  }
  return (
    <div className="card" style={{ padding: compact ? '6px 14px' : '6px 16px' }}>
      {liste.map((o, i) => {
        const etat = fait(d, o, jour)
        const auto = !!(o.auto && AUTO[o.auto])
        const s = serie(d, o)
        return (
          <div key={o.id} className="row" style={{ padding: compact ? '9px 0' : '12px 0', borderTop: i ? '1px solid var(--line)' : 'none', position: 'relative' }}>
            <button style={{ display: 'flex', gap: 10, alignItems: 'center', flex: 1, minWidth: 0, textAlign: 'left' }} onClick={() => modifier?.(o)}>
              <span style={{ fontSize: compact ? 18 : 22 }}>{o.emoji}</span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontWeight: 600, fontSize: compact ? 14 : 15, textDecoration: etat ? 'line-through' : 'none', opacity: etat ? 0.6 : 1 }}>{o.titre}</span>
                <span className="small muted" style={{ fontSize: 11.5 }}>
                  <span style={{ color: CATEGORIES[o.categorie] ?? 'var(--muted)' }}>●</span> {o.categorie}{auto ? ' · auto' : ''}{s > 0 ? ` · 🔥 ${s} j` : ''}
                </span>
              </span>
            </button>
            <AnimatePresence>
              {bonus === o.id && (
                <motion.span initial={{ opacity: 1, y: 0 }} animate={{ opacity: 0, y: -26 }} exit={{ opacity: 0 }} transition={{ duration: 0.9 }}
                  style={{ position: 'absolute', right: 6, top: 0, fontSize: 12, fontWeight: 800, color: '#a371f7' }}>+5 XP</motion.span>
              )}
            </AnimatePresence>
            <motion.button whileTap={{ scale: 0.8 }} disabled={auto} onClick={() => basculer(o)}
              style={{ width: 34, height: 34, flex: 'none', borderRadius: 99, display: 'grid', placeItems: 'center', fontWeight: 800,
                border: `2px solid ${etat ? 'var(--green)' : etat === false && auto ? 'var(--red)' : 'var(--line)'}`,
                background: etat ? 'var(--green)' : 'transparent', color: etat ? '#06130c' : 'var(--muted)' }}>
              <motion.span key={String(etat)} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}>
                {etat ? '✓' : auto ? (etat === false ? '✗' : '⏳') : ''}
              </motion.span>
            </motion.button>
          </div>
        )
      })}
    </div>
  )
}

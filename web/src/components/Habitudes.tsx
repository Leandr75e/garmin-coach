import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { aujourdhui } from '../lib/dates'
import type { Donnees, SuiviVie } from '../lib/types'
import { CATEGORIES, faite, idJour, missionsDuJour, MONTRE, parMontre, suivi } from '../lib/vie'
import { vibrer } from '../lib/vibrer'

/** Les missions du jour (imposées par l'app), à cocher. Les "auto" se valident toutes seules. */
export function MissionsDuJour({ d, sauver, compact }: { d: Donnees; sauver: (s: SuiviVie) => Promise<void>; compact?: boolean }) {
  const jour = aujourdhui()
  const [bonus, setBonus] = useState<string | null>(null)
  const missions = missionsDuJour(jour)
  return (
    <div className="card" style={{ padding: compact ? '6px 14px' : '6px 16px' }}>
      {missions.map((m, i) => {
        const etat = faite(d, m, jour)
        const montre = parMontre(d, m, jour)
        const auto = !!m.auto || montre
        const basculer = async () => {
          if (!etat) { vibrer([10, 30, 10]); setBonus(m.id); setTimeout(() => setBonus(null), 900) } else vibrer(6)
          await sauver(suivi(idJour(m.id, jour), m.id, jour, etat ? 0 : 1))
        }
        return (
          <div key={m.id} className="row" style={{ padding: compact ? '9px 0' : '12px 0', borderTop: i ? '1px solid var(--line)' : 'none', position: 'relative' }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flex: 1, minWidth: 0 }}>
              <span style={{ fontSize: compact ? 18 : 22 }}>{m.emoji}</span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontWeight: 600, fontSize: compact ? 14 : 15, textDecoration: etat ? 'line-through' : 'none', opacity: etat ? 0.6 : 1 }}>{m.titre}</span>
                <span className="small muted" style={{ fontSize: 11.5 }}>
                  <span style={{ color: CATEGORIES[m.categorie] ?? 'var(--muted)' }}>●</span> {m.categorie}{montre ? ' · ⌚ validée par ta montre' : m.auto ? ` · ⚡ ${m.detail ?? 'automatique'}` : m.montre ? ` · ⌚ auto si ${MONTRE[m.montre].texte}` : ''}
                </span>
              </span>
            </div>
            <AnimatePresence>
              {bonus === m.id && (
                <motion.span initial={{ opacity: 1, y: 0 }} animate={{ opacity: 0, y: -26 }} exit={{ opacity: 0 }} transition={{ duration: 0.9 }}
                  style={{ position: 'absolute', right: 6, top: 0, fontSize: 12, fontWeight: 600, color: '#9888f0' }}>+10 XP</motion.span>
              )}
            </AnimatePresence>
            <motion.button whileTap={{ scale: 0.8 }} disabled={auto} onClick={basculer}
              style={{ width: 34, height: 34, flex: 'none', borderRadius: 99, display: 'grid', placeItems: 'center', fontWeight: 600,
                border: `2px solid ${etat ? 'var(--green)' : etat === false ? 'var(--red)' : 'var(--line)'}`,
                background: etat ? 'var(--green)' : 'transparent', color: etat ? '#03140d' : 'var(--muted)' }}>
              <motion.span key={String(etat)} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}>
                {etat ? '✓' : etat === false ? '✗' : auto ? '⏳' : ''}
              </motion.span>
            </motion.button>
          </div>
        )
      })}
    </div>
  )
}

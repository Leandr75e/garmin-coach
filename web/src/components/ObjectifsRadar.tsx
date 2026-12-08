/** 🎯 Les objectifs proposés d'après ton radar, à adopter en un geste (ils arrivent dans tes objectifs à moyen terme) */
import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import type { ObjectifRadar } from '../lib/caracteristiques'
import { objectifDuRadar } from '../lib/todo'
import type { ObjectifVie } from '../lib/types'
import { vibrer } from '../lib/vibrer'

export function ObjectifsRadar({ liste, adopter }: { liste: ObjectifRadar[]; adopter?: (o: ObjectifVie) => Promise<void> }) {
  const [adopte, setAdopte] = useState<string | null>(null)
  return (
    <div>
      <AnimatePresence>
        {adopte && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            className="small" style={{ color: 'var(--green)', fontWeight: 600, marginBottom: 8, overflow: 'hidden' }}>
            ✓ « {adopte} » est dans tes objectifs (Missions › Objectifs)
          </motion.div>
        )}
      </AnimatePresence>
      {!liste.length && <div className="small muted">Ton radar est déjà très complet : rien à proposer pour l'instant.</div>}
      {liste.map((o, i) => (
        <motion.div key={o.titre} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }}
          style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '10px 0', borderTop: i ? '1px solid var(--line)' : 'none' }}>
          <span style={{ width: 40, height: 40, flex: 'none', borderRadius: 12, display: 'grid', placeItems: 'center', fontSize: 20,
            background: `color-mix(in srgb, ${o.carac.couleur} 16%, transparent)`, border: `1px solid color-mix(in srgb, ${o.carac.couleur} 40%, transparent)` }}>{o.emoji}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600, fontSize: 14.5, lineHeight: 1.25 }}>{o.titre}</div>
            <div className="small muted" style={{ fontSize: 11.5, marginTop: 2 }}>{o.pourquoi} · {o.etapes.length} étapes</div>
          </div>
          {adopter && (
            <button className="chip on" style={{ flex: 'none', fontSize: 12.5 }}
              onClick={async (e) => { e.stopPropagation(); vibrer([10, 30, 10]); await adopter(objectifDuRadar(o)); setAdopte(o.titre) }}>Adopter</button>
          )}
        </motion.div>
      ))}
    </div>
  )
}

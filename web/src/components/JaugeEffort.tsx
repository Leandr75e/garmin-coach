import { motion } from 'motion/react'

/** Barre 0-21 avec la zone d'effort conseillée en surbrillance (et l'effort déjà fait aujourd'hui) */
export function JaugeEffort({ min, max, fait }: { min: number; max: number; fait?: number | null }) {
  const pc = (x: number) => `${(x / 21) * 100}%`
  return (
    <div>
      <div className="row" style={{ marginBottom: 8 }}>
        <span className="small muted" style={{ letterSpacing: '.08em' }}>EFFORT CONSEILLÉ</span>
        <span style={{ fontWeight: 250, fontSize: 20 }}>{min} – {max}<span className="muted small"> /21</span></span>
      </div>
      <div style={{ position: 'relative', height: 12, borderRadius: 99, background: 'var(--card-2)', overflow: 'hidden' }}>
        <motion.div
          initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.4, duration: 0.8, ease: 'easeOut' }}
          style={{ position: 'absolute', left: pc(min), width: pc(max - min), top: 0, bottom: 0, borderRadius: 99,
            transformOrigin: 'left', background: 'linear-gradient(90deg, #5aa9f0, #3ddc97)' }}
        />
        {fait != null && fait > 0 && (
          <motion.div
            initial={{ left: 0 }} animate={{ left: pc(Math.min(fait, 21)) }} transition={{ delay: 0.9, duration: 0.7 }}
            style={{ position: 'absolute', top: -2, bottom: -2, width: 4, marginLeft: -2, borderRadius: 4, background: '#fff' }}
          />
        )}
      </div>
      <div className="row small muted" style={{ marginTop: 6 }}>
        <span>0</span>
        {fait != null && fait > 0 && <span>Fait aujourd'hui : {fait.toFixed(1).replace('.', ',')}</span>}
        <span>21</span>
      </div>
    </div>
  )
}

import type { ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'

/** Une fiche qui monte du bas de l'écran (on la ferme en tapant à côté ou en la glissant vers le bas) */
export function Fiche({ ouverte, fermer, titre, children, glisser = true }: { ouverte: boolean; fermer: () => void; titre: string; children: ReactNode; glisser?: boolean }) {
  return (
    <AnimatePresence>
      {ouverte && (
        <>
          <motion.div onClick={fermer} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ position: 'fixed', inset: 0, background: '#000a', zIndex: 50 }} />
          <motion.div
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 38 }}
            drag={glisser ? 'y' : false} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, i) => { if (i.offset.y > 100 || i.velocity.y > 500) fermer() }}
            style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 51, maxHeight: '86dvh', overflowY: 'auto',
              background: 'var(--card)', borderTop: '1px solid var(--line)', borderRadius: '26px 26px 0 0',
              padding: '10px 18px calc(env(safe-area-inset-bottom) + 24px)', maxWidth: 520, margin: '0 auto' }}>
            <div style={{ width: 40, height: 5, borderRadius: 9, background: 'var(--line)', margin: '0 auto 14px' }} />
            <div className="row" style={{ marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: 22 }}>{titre}</h2>
              <button className="chip" onClick={fermer}>Fermer</button>
            </div>
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}

import type { ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { createPortal } from 'react-dom'

/** Une fiche qui monte du bas de l'écran (on la ferme en tapant à côté ou en la glissant vers le bas) */
export function Fiche({ ouverte, fermer, titre, children, glisser = true }: { ouverte: boolean; fermer: () => void; titre: string; children: ReactNode; glisser?: boolean }) {
  // Rendue directement dans <body> : une carte en verre fumé (backdrop-filter) ne peut pas la piéger
  return createPortal(
    <AnimatePresence>
      {ouverte && (
        <>
          <motion.div onClick={fermer} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.6)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', zIndex: 50 }} />
          <motion.div
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 38 }}
            drag={glisser ? 'y' : false} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, i) => { if (i.offset.y > 100 || i.velocity.y > 500) fermer() }}
            style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 51, maxHeight: '86dvh', overflowY: 'auto',
              background: 'rgba(11,12,15,.94)', backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)', border: '1px solid var(--line)', borderBottom: 0, borderRadius: '28px 28px 0 0', boxShadow: '0 -20px 60px -20px #000',
              padding: '10px 18px calc(env(safe-area-inset-bottom) + 24px)', maxWidth: 520, margin: '0 auto' }}>
            <div style={{ width: 40, height: 5, borderRadius: 9, background: 'var(--line-2)', margin: '0 auto 14px' }} />
            <div className="row" style={{ marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 300 }}>{titre}</h2>
              <button className="chip" onClick={fermer}>Fermer</button>
            </div>
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  )
}

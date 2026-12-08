import { useEffect, useRef, type ReactNode } from 'react'
import { animate, AnimatePresence, motion, useMotionValue } from 'motion/react'
import { createPortal } from 'react-dom'

const SEUIL = 110       // px tirés vers le bas pour fermer
const FLICK = 0.6       // ou un coup sec (px/ms)
let ouvertes = 0        // fiches ouvertes en ce moment (une fiche peut en ouvrir une autre)

/** Une fiche qui monte du bas de l'écran (on la ferme en tapant à côté ou en la glissant vers le bas) */
export function Fiche({ ouverte, fermer, titre, children, glisser = true }: { ouverte: boolean; fermer: () => void; titre: string; children: ReactNode; glisser?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const y = useMotionValue<number | string>('100%')
  const fermerRef = useRef(fermer)
  useEffect(() => { fermerRef.current = fermer })

  // Tant qu'une fiche est ouverte, le fond animé (aurores, décor du thème) se met en pause : il est caché derrière
  // le voile, et sinon le téléphone doit recalculer tous les flous à chaque image (c'était la cause des saccades).
  useEffect(() => {
    if (!ouverte) return
    const html = document.documentElement
    ouvertes++
    html.dataset.fiche = ''
    return () => { if (--ouvertes <= 0) { ouvertes = 0; delete html.dataset.fiche } }
  }, [ouverte])

  // Glisser vers le bas pour fermer, même quand la fiche défile : on ne tire la fiche que si son contenu est
  // déjà tout en haut. Les curseurs et champs de saisie gardent leurs gestes.
  useEffect(() => {
    const el = ref.current
    if (!ouverte || !glisser || !el) return
    let x0 = 0, y0 = 0, t0 = 0, actif = false, tire = false, dernier = { y: 0, t: 0 }, vitesse = 0
    const debut = (e: TouchEvent) => {
      const cible = e.target as HTMLElement
      actif = !cible.closest('input, textarea, select, [data-sans-glisser]') && el.scrollTop <= 0
      tire = false
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = e.timeStamp
      dernier = { y: y0, t: t0 }; vitesse = 0
    }
    const bouge = (e: TouchEvent) => {
      if (!actif) return
      const dx = e.touches[0].clientX - x0, dy = e.touches[0].clientY - y0
      if (!tire) {
        if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return
        // Geste vers le haut ou de côté : c'est un défilement normal
        if (dy <= 0 || Math.abs(dx) > Math.abs(dy) || el.scrollTop > 0) { actif = false; return }
        tire = true
      }
      e.preventDefault()
      const now = e.timeStamp
      if (now > dernier.t) vitesse = (e.touches[0].clientY - dernier.y) / (now - dernier.t)
      dernier = { y: e.touches[0].clientY, t: now }
      y.set(Math.max(0, dy))
    }
    const fin = () => {
      if (!actif || !tire) { actif = false; return }
      actif = false; tire = false
      const dy = Number(y.get()) || 0
      if (dy > SEUIL || (vitesse > FLICK && dy > 30)) fermerRef.current()
      else animate(y, 0, { type: 'spring', stiffness: 500, damping: 40 })
    }
    el.addEventListener('touchstart', debut, { passive: true })
    el.addEventListener('touchmove', bouge, { passive: false })
    el.addEventListener('touchend', fin)
    el.addEventListener('touchcancel', fin)
    return () => {
      el.removeEventListener('touchstart', debut)
      el.removeEventListener('touchmove', bouge)
      el.removeEventListener('touchend', fin)
      el.removeEventListener('touchcancel', fin)
    }
  }, [ouverte, glisser, y])

  // Rendue directement dans <body> : une carte en verre fumé (backdrop-filter) ne peut pas la piéger.
  // La feuille n'a pas de flou à elle : elle est presque opaque, posée sur un voile déjà flouté (un flou de moins à chaque image)
  return createPortal(
    <AnimatePresence>
      {ouverte && (
        <>
          <motion.div onClick={fermer} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.6)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', zIndex: 50 }} />
          <motion.div ref={ref}
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 38 }}
            style={{ y, position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 51, maxHeight: '86dvh', overflowY: 'auto', overscrollBehavior: 'contain',
              background: 'var(--feuille, rgba(11,12,15,.94))', border: '1px solid var(--line)', borderBottom: 0, borderRadius: '28px 28px 0 0', boxShadow: '0 -20px 60px -20px #000',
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

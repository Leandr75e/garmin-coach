/** 💎 Ta pierre à l'écran : vivante (3D, elle te suit du regard, tu peux la faire tourner) ou en petit dans les listes. */
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { dessiner, type Eclat, type Humeur, type Pose } from '../lib/gemme3d'
import { GRADES } from '../lib/grades'
import { titrePierre, type EtatPierre } from '../lib/pierre'
import { vibrer } from '../lib/vibrer'

const immobile = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
const preparer = (c: HTMLCanvasElement, taille: number) => {
  const dpr = Math.min(2, devicePixelRatio || 1)
  const cote = Math.round(taille * dpr)
  if (c.width !== cote || c.height !== cote) { c.width = cote; c.height = cote }   // la hauteur aussi : un canvas neuf fait 300 × 150
  const ctx = c.getContext('2d')
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx?.clearRect(0, 0, taille, taille)
  return ctx
}

/** Une pierre fixe, pour les listes et les petites tailles (dessinée une seule fois) */
export function PetitePierre({ stade, taille = 40, eteinte }: { stade: number; taille?: number; eteinte?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current && preparer(ref.current, taille)
    if (ctx) dessiner(ctx, { stade, couleur: GRADES[stade].couleur, cx: taille / 2, cy: taille / 2, rayon: taille * 0.46, rx: 0.1, ry: -0.12, t: 3, eclat: 0.8, humeur: 'calme', yeux: false, regard: [0, 0], tasse: 0, simple: taille < 60 })
  }, [stade, taille])
  return <canvas ref={ref} aria-hidden style={{ width: taille, height: taille, flex: 'none', display: 'block', opacity: eteinte ? 0.3 : 1, filter: eteinte ? 'saturate(.5)' : undefined }} />
}

/**
 * La pierre vivante. « taille » est celle du cadre : la pierre en occupe les deux tiers, le reste sert à sa lumière et à ses éclats.
 * Elle ne se dessine que quand on la voit : en pause hors de l'écran, sous une fiche ouverte ou quand l'app est en arrière-plan.
 */
export function Pierre({ stade, taille = 220, eclat = 0.8, aura, humeur = 'calme', eclats, toucher, tasse = 0 }: {
  stade: number; taille?: number; eclat?: number; aura?: string; humeur?: Humeur; eclats?: Eclat[]; toucher?: () => void; tasse?: number
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const props = useRef({ stade, eclat, humeur, eclats, tasse })
  const jeu = useRef({ ry: 0, vy: 0, rx: 0, vx: 0, regard: [0, 0], cible: [0, 0], tasse: 0, tient: false, x: 0, y: 0, tx: 0, bouge: 0 })
  const redessiner = useRef<() => void>(() => {})
  useEffect(() => { props.current = { stade, eclat, humeur, eclats, tasse }; if (tasse) jeu.current.tasse = 1; redessiner.current() })

  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const fixe = immobile(), depart = performance.now() - 2000
    let visible = true, image = 0, avant = 0, montre = 0
    const poser = (t: number): Pose => {
      const p = props.current, j = jeu.current
      return { stade: p.stade, couleur: GRADES[p.stade].couleur, cx: taille / 2, cy: taille / 2, rayon: taille * 0.335, t, eclat: p.eclat, humeur: p.humeur, yeux: true,
        rx: -0.06 + Math.sin(t * 0.43) * 0.1 + j.rx, ry: Math.sin(t * 0.31) * 0.26 + j.ry, regard: [j.regard[0], j.regard[1]], tasse: j.tasse * Math.cos(j.tasse * 5), eclats: p.eclats }
    }
    const peindre = (ms: number) => { const ctx = preparer(c, taille); if (ctx) dessiner(ctx, poser(fixe ? 0.6 : (ms - depart) / 1000)) }
    const boucle = (ms: number) => {
      image = requestAnimationFrame(boucle)
      // ~30 images par seconde suffisent (60 pendant qu'on joue avec elle) : le téléphone reste froid
      if (ms - avant < (jeu.current.tient || Math.abs(jeu.current.vy) + Math.abs(jeu.current.vx) > 0.02 ? 14 : 31)) return
      const dt = Math.min(0.05, (ms - avant) / 1000), j = jeu.current
      avant = ms
      if (document.documentElement.dataset.fiche !== undefined) return
      if (!j.tient) {
        // Lancée, elle tourne (dans les deux sens) puis revient se poser de face
        const poserDeFace = (angle: number, vitesse: number): [number, number] => {
          const tour = Math.PI * 2, face = Math.round(angle / tour) * tour
          const v = vitesse + (Math.abs(vitesse) > 3 ? 0 : (face - angle) * 14 * dt) - vitesse * 1.9 * dt, a = angle + v * dt
          return Math.abs(v) < 0.02 && Math.abs(face - a) < 0.01 ? [0, 0] : [a, v]
        }
        ;[j.ry, j.vy] = poserDeFace(j.ry, j.vy)
        ;[j.rx, j.vx] = poserDeFace(j.rx, j.vx)
      }
      j.tasse = Math.max(0, j.tasse - dt * 1.9)
      for (const i of [0, 1]) j.regard[i] += (j.cible[i] - j.regard[i]) * Math.min(1, dt * 8)
      peindre(ms)
      if (!montre) { montre = 1; c.style.opacity = '1' }
    }
    const marche = () => { cancelAnimationFrame(image); image = 0; if (fixe) { peindre(0); c.style.opacity = '1' } else if (visible && !document.hidden) image = requestAnimationFrame(boucle) }
    redessiner.current = () => { if (fixe) peindre(0) }
    const vue = new IntersectionObserver(([e]) => { visible = e.isIntersecting; marche() })
    vue.observe(c)
    // Elle suit ton doigt du regard
    let retour = 0
    const suivre = (e: globalThis.PointerEvent) => {
      const b = c.getBoundingClientRect(), dx = e.clientX - (b.left + b.width / 2), dy = e.clientY - (b.top + b.height / 2), l = Math.hypot(dx, dy) || 1, k = Math.min(1, l / 130)
      jeu.current.cible = [(dx / l) * k, (dy / l) * k]
      clearTimeout(retour); retour = window.setTimeout(() => { jeu.current.cible = [0, 0] }, 2200)
    }
    addEventListener('pointerdown', suivre, { passive: true }); addEventListener('pointermove', suivre, { passive: true })
    document.addEventListener('visibilitychange', marche)
    marche()
    return () => {
      cancelAnimationFrame(image); clearTimeout(retour); vue.disconnect(); redessiner.current = () => {}
      removeEventListener('pointerdown', suivre); removeEventListener('pointermove', suivre); document.removeEventListener('visibilitychange', marche)
    }
  }, [taille])

  const prendre = (e: PointerEvent) => { const j = jeu.current; j.tient = true; j.x = e.clientX; j.y = e.clientY; j.tx = e.timeStamp; j.bouge = 0; j.vy = 0; j.vx = 0; e.currentTarget.setPointerCapture(e.pointerId) }
  const tourner = (e: PointerEvent) => {
    const j = jeu.current
    if (!j.tient) return
    const dx = e.clientX - j.x, dy = e.clientY - j.y, dt = Math.max(4, e.timeStamp - j.tx) / 1000
    // Tête en bas, la gauche et la droite s'inversent : on les remet dans le sens du doigt
    const ay = dx * 0.011 * (Math.cos(j.rx) < 0 ? -1 : 1), ax = -dy * 0.011
    j.ry += ay; j.vy = j.vy * 0.5 + (ay / dt) * 0.5
    j.rx += ax; j.vx = j.vx * 0.5 + (ax / dt) * 0.5
    j.x = e.clientX; j.y = e.clientY; j.tx = e.timeStamp; j.bouge += Math.abs(dx) + Math.abs(dy)
  }
  const lacher = (e: PointerEvent) => {
    const j = jeu.current
    if (!j.tient) return
    j.tient = false; j.vy = Math.max(-16, Math.min(16, j.vy)); j.vx = Math.max(-16, Math.min(16, j.vx))
    if (e.type === 'pointerup' && j.bouge < 8) { j.vy = 0; j.vx = 0; j.tasse = 1; toucher?.() }
  }
  const lueur = aura ?? GRADES[stade].couleur
  return (
    <div className="pierre" style={{ width: taille, height: taille }}>
      <div className="lueur" style={{ background: `radial-gradient(circle, ${lueur}, transparent 66%)`, opacity: (0.1 + stade * 0.022) * (0.5 + eclat * 0.8) }} />
      {stade === 7 && <div className="couronne" style={{ inset: taille * 0.13, '--c1': '#e6c178', '--c2': '#f0a35e', '--c3': '#8f74f7' } as CSSProperties} />}
      <canvas ref={canvas} style={{ width: taille, height: taille, opacity: 0, touchAction: 'none' }} role={toucher ? 'button' : 'img'} tabIndex={toucher ? 0 : undefined}
        aria-label={toucher ? `Ta pierre, grade ${GRADES[stade].nom}. Touche-la pour lui parler` : `Pierre, grade ${GRADES[stade].nom}`}
        onKeyDown={toucher && ((e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toucher() } })}
        onPointerDown={prendre} onPointerMove={tourner} onPointerUp={lacher} onPointerCancel={lacher} />
    </div>
  )
}

/** La pierre qui parle : on la touche, elle se tasse, sourit et dit quelque chose */
export function PierreParlante({ p, taille, eclat, humeur, eclats, phrases }: { p: EtatPierre; taille?: number; eclat?: number; humeur?: Humeur; eclats?: Eclat[]; phrases: string[] }) {
  const [touches, setTouches] = useState(0)
  const [parle, setParle] = useState(false)
  useEffect(() => {
    if (!touches) return
    setParle(true)
    const t = setTimeout(() => setParle(false), 3400)
    return () => clearTimeout(t)
  }, [touches])
  const phrase = phrases[(Math.max(1, touches) - 1) % phrases.length]
  return (
    <div style={{ position: 'relative', display: 'grid', justifyItems: 'center' }}>
      <AnimatePresence mode="wait">
        {parle && (
          <motion.p key={phrase} className="bulle" role="status" initial={{ opacity: 0, y: 10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4 }} transition={{ type: 'spring', stiffness: 420, damping: 28 }}>{phrase}</motion.p>
        )}
      </AnimatePresence>
      <Pierre stade={p.stade} aura={p.astre.couleur} taille={taille} eclat={eclat} humeur={parle ? 'joie' : humeur} eclats={eclats} toucher={() => { vibrer(14); setTouches((n) => n + 1) }} />
    </div>
  )
}

/** Son nom et le chemin vers le grade suivant */
export function NomPierre({ p, taille = 26 }: { p: EtatPierre; taille?: number }) {
  return (
    <div className="nom-pierre">
      <h2 style={{ fontSize: taille, '--g1': p.couleur, '--g2': p.astre.couleur } as CSSProperties}>{titrePierre(p)}</h2>
      {p.suivant ? <>
        <div className="jauge"><motion.i initial={{ width: 0 }} animate={{ width: `${Math.max(4, p.part * 100)}%` }} transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }} style={{ background: `linear-gradient(90deg, ${p.couleur}, ${p.suivant.couleur})` }} /></div>
        <p className="small muted">{p.indice} points. Encore {p.suivant.reste} avant {p.suivant.nom}.</p>
      </> : <p className="small muted">{p.indice} points. Le plus haut état de la pierre.</p>}
    </div>
  )
}

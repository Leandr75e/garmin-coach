import { useMemo, useState, type CSSProperties } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { arsenal, ligneCoffre, lignesContenu, tirerContenu, type Coffre as TypeCoffre, type Contenu } from '../lib/arsenal'
import { RARETES } from '../lib/gamification'
import type { Donnees, SuiviVie } from '../lib/types'
import { vibrer } from '../lib/vibrer'

const COUPS = 3   // il faut taper 3 fois sur le coffre pour l'ouvrir

/** 🎁 Ouverture des coffres : tape pour le faire trembler, la couleur trahit sa rareté au 2e coup, il s'ouvre au 3e */
export function OuvertureCoffres({ d, fermer, sauver }: { d: Donnees; fermer: () => void; sauver: (s: SuiviVie) => Promise<void> }) {
  const a = useMemo(() => arsenal(d), [d])
  const [ouvert, setOuvert] = useState<{ c: TypeCoffre; contenu: Contenu } | null>(null)
  const [coups, setCoups] = useState(0)
  const prochain = a.aOuvrir[0] ?? null
  // Le contenu est tiré dès maintenant (reproductible) : la couleur peut l'annoncer avant l'ouverture
  const apercu = useMemo(() => (prochain ? tirerContenu(d, a, prochain) : null), [prochain?.id])   // eslint-disable-line react-hooks/exhaustive-deps
  const enCours = ouvert ?? (prochain && apercu ? { c: prochain, contenu: apercu } : null)
  const couleur = enCours ? RARETES[enCours.contenu.r].couleur : '#ffffff'
  const indice = ouvert ? couleur : coups >= 2 ? couleur : '#ffffff'

  const taper = async () => {
    if (ouvert || !prochain || !apercu) return
    const n = coups + 1
    setCoups(n)
    if (n < COUPS) { vibrer(n === 1 ? 15 : 30); return }
    vibrer(['legendaire', 'mythique'].includes(apercu.r) ? [40, 60, 40, 60, 120, 60, 200] : [30, 50, 80])
    setOuvert({ c: prochain, contenu: apercu })
    await sauver(ligneCoffre(prochain, apercu))
  }
  const suivant = () => { vibrer(8); setOuvert(null); setCoups(0) }
  const lignes = ouvert ? lignesContenu(ouvert.contenu) : []
  const reste = a.aOuvrir.length

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      style={{ position: 'fixed', inset: 0, zIndex: 80, background: `radial-gradient(120% 70% at 50% 35%, color-mix(in srgb, ${indice} 16%, #0b0c10f2), #040506fa 65%)`,
        transition: 'background .6s', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        padding: 'calc(env(safe-area-inset-top) + 20px) 20px calc(env(safe-area-inset-bottom) + 20px)', overflowX: 'hidden', overflowY: 'auto' }}>
      {!enCours ? (
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 44 }}>✨</div>
          <div style={{ fontSize: 20, fontWeight: 300, margin: '8px 0 18px' }}>Plus de coffre pour l'instant</div>
          <button className="btn ghost" onClick={fermer}>Fermer</button>
        </div>
      ) : (
        <div style={{ width: '100%', maxWidth: 380, textAlign: 'center' }}>
          <div style={{ fontSize: 12, letterSpacing: '.3em', fontWeight: 600, color: ouvert ? couleur : 'var(--muted)' }}>
            {ouvert ? `COFFRE ${RARETES[ouvert.contenu.r].nom.toUpperCase()}` : `COFFRE · ${enCours.c.source.toUpperCase()}`}
          </div>
          <motion.div animate={{ height: ouvert ? 150 : 230 }} style={{ position: 'relative', display: 'grid', placeItems: 'center', margin: '8px 0' }}>
            {/* Rayons de lumière derrière le coffre */}
            <AnimatePresence>
              {ouvert && <motion.div key="rayons" className="rayons" initial={{ opacity: 0, scale: 0.3 }} animate={{ opacity: 0.55, scale: 1 }} transition={{ duration: 0.7 }}
                style={{ width: 420, height: 420, '--c': couleur } as CSSProperties} />}
            </AnimatePresence>
            <motion.div animate={{ opacity: coups ? 0.35 + coups * 0.2 : 0.2, scale: ouvert ? 1.5 : 1 + coups * 0.12 }}
              style={{ position: 'absolute', width: 160, height: 160, borderRadius: 99, background: `radial-gradient(circle, ${indice}, transparent 68%)`, filter: 'blur(14px)' }} />
            <AnimatePresence mode="wait">
              {!ouvert ? (
                <motion.button key="ferme" onClick={taper} aria-label="Ouvrir le coffre"
                  initial={coups ? { rotate: 0 } : { y: -260, rotate: -8 }}
                  animate={coups ? { rotate: [0, -6 * coups, 6 * coups, -4 * coups, 0], scale: [1, 1.08, 1] } : { y: 0, rotate: 0 }}
                  exit={{ scale: 1.6, opacity: 0, transition: { duration: 0.25 } }}
                  transition={coups ? { duration: 0.35 } : { type: 'spring', stiffness: 260, damping: 14 }}
                  style={{ fontSize: 120, lineHeight: 1, filter: `drop-shadow(0 0 ${10 + coups * 10}px ${indice})`, position: 'relative' }}>🎁</motion.button>
              ) : (
                <motion.div key="ouvert" initial={{ scale: 0.2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 12 }}
                  style={{ position: 'relative' }}>
                  <div className={ouvert.contenu.r === 'mythique' ? 'mythique-texte' : undefined}
                    style={{ fontSize: 40, fontWeight: 300, letterSpacing: '.06em', color: couleur, textShadow: `0 2px 14px #000, 0 0 34px ${couleur}` }}>{RARETES[ouvert.contenu.r].nom}</div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>

          {!ouvert ? (
            <motion.div key={coups} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="small muted">
              {coups === 0 ? 'Touche le coffre' : coups === 1 ? 'Encore…' : 'Une dernière fois !'}
              <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginTop: 10 }}>
                {Array.from({ length: COUPS }, (_, k) => <span key={k} style={{ width: 8, height: 8, borderRadius: 9, background: k < coups ? indice : 'var(--line-2)', transition: 'background .3s' }} />)}
              </div>
            </motion.div>
          ) : (
            <div>
              {lignes.map((l, i) => (
                <motion.div key={i} initial={{ opacity: 0, y: 24, scale: 0.85 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ delay: 0.35 + i * 0.28, type: 'spring', stiffness: 260, damping: 16 }}
                  style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', marginBottom: 8, borderRadius: 16, textAlign: 'left',
                    background: `linear-gradient(120deg, color-mix(in srgb, ${l.couleur} 16%, #0b0c0f), #08090bcc)`, border: `1px solid color-mix(in srgb, ${l.couleur} 50%, transparent)` }}>
                  <span style={{ width: 40, height: 40, flex: 'none', borderRadius: 12, display: 'grid', placeItems: 'center', fontSize: 22,
                    background: `radial-gradient(circle at 35% 30%, #fff4, color-mix(in srgb, ${l.couleur} 60%, transparent))` }}>{l.emoji}</span>
                  <span><span style={{ display: 'block', fontWeight: 600 }}>{l.texte}</span><span className="small muted">{l.sous}</span></span>
                </motion.div>
              ))}
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 + lignes.length * 0.28 }} style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {reste > 0
                  ? <><button className="btn" onClick={suivant}>Coffre suivant ({reste})</button><button className="small muted" style={{ padding: 6 }} onClick={fermer}>Plus tard</button></>
                  : <button className="btn" onClick={fermer}>Récupérer</button>}
              </motion.div>
            </div>
          )}
        </div>
      )}
    </motion.div>
  )
}

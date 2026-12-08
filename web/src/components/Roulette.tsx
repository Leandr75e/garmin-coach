import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { aujourdhui } from '../lib/dates'
import type { SuiviVie } from '../lib/types'
import { CATEGORIES, idRoulette, NIVEAUX, niveauDe, optionsRoulette, TOUTES_MISSIONS, type Mission } from '../lib/vie'
import { vibrer } from '../lib/vibrer'

/** Pour ouvrir la roulette depuis n'importe où (la ligne 🎰 des missions du jour) */
export const EVENEMENT_ROULETTE = 'garmin-coach-roulette'
export const ouvrirRoulette = () => window.dispatchEvent(new Event(EVENEMENT_ROULETTE))

const SYMBOLES = [...new Set(TOUTES_MISSIONS.map((m) => m.emoji))]
const ARRETS = [1100, 1700, 2300]   // chaque rouleau s'arrête l'un après l'autre (ms)

/** Un rouleau de machine à sous : les emojis défilent puis s'arrêtent sur la mission */
function Rouleau({ m, arrete, couleur }: { m: Mission; arrete: boolean; couleur: string }) {
  const [i, setI] = useState(() => Math.floor(Math.random() * SYMBOLES.length))
  useEffect(() => {
    if (arrete) return
    const t = setInterval(() => setI((x) => (x + 1 + Math.floor(Math.random() * 3)) % SYMBOLES.length), 70)
    return () => clearInterval(t)
  }, [arrete])
  return (
    <div style={{ height: 74, borderRadius: 14, overflow: 'hidden', position: 'relative', display: 'grid', placeItems: 'center',
      background: 'linear-gradient(180deg, #000a, #fff1 50%, #000a)', boxShadow: `inset 0 0 0 1px ${couleur}55, inset 0 8px 14px #000c, inset 0 -8px 14px #000c` }}>
      {arrete ? (
        <motion.span key="fin" initial={{ y: -50, scale: 0.6 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 13 }}
          style={{ fontSize: 40, filter: `drop-shadow(0 0 10px ${couleur})` }}>{m.emoji}</motion.span>
      ) : (
        <motion.span key={i} initial={{ y: -36, opacity: 0.4 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.06, ease: 'linear' }}
          style={{ fontSize: 36, filter: 'blur(1.2px)' }}>{SYMBOLES[i]}</motion.span>
      )}
    </div>
  )
}

/** 🎰 La roulette du matin : 3 missions (facile, costaud, héroïque), tu en gardes une */
export function Roulette({ fermer, sauverSuivi }: { fermer: () => void; sauverSuivi: (s: SuiviVie) => Promise<void> }) {
  const jour = aujourdhui()
  const options = optionsRoulette(jour)
  const [arrets, setArrets] = useState(0)
  const [choisi, setChoisi] = useState<number | null>(null)
  const [valide, setValide] = useState(false)
  const minuteurs = useRef<number[]>([])
  const lancer = () => {
    minuteurs.current.forEach(clearTimeout)
    setArrets(0); setChoisi(null)
    vibrer(8)
    minuteurs.current = ARRETS.map((ms, k) => window.setTimeout(() => { setArrets(k + 1); vibrer(k === 2 ? [20, 40, 30] : 14) }, ms))
  }
  useEffect(() => { lancer(); return () => minuteurs.current.forEach(clearTimeout) }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  const fini = arrets >= 3
  const garder = async () => {
    if (choisi == null) return
    const m = options[choisi]
    setValide(true)
    vibrer([20, 60, 20, 60, 80])
    await sauverSuivi({ id: idRoulette(jour), objectif_id: m.id, jour, valeur: 0, note: 'roulette' })
    setTimeout(fermer, 1300)
  }
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'radial-gradient(120% 80% at 50% 20%, #241a0bf0, #050608f7 60%)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)',
        display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 'calc(env(safe-area-inset-top) + 20px) 14px calc(env(safe-area-inset-bottom) + 20px)' }}>
      <div style={{ maxWidth: 460, width: '100%', margin: '0 auto' }}>
        <motion.div initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} style={{ textAlign: 'center', marginBottom: 18 }}>
          <div style={{ fontSize: 12, letterSpacing: '.3em', color: '#e6c178', fontWeight: 600 }}>ROULETTE DU MATIN</div>
          <div style={{ fontSize: 26, fontWeight: 250, marginTop: 4 }}>{valide ? 'Mission acceptée 🔥' : fini ? 'Choisis ta mission' : 'Ça tourne…'}</div>
          <div className="small muted" style={{ marginTop: 4 }}>Plus elle est dure, plus elle rapporte… et plus elle coûte si tu la rates à minuit.</div>
        </motion.div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          {options.map((m, k) => {
            const n = NIVEAUX[niveauDe(m)], arrete = arrets > k, selection = choisi === k
            const eteint = choisi != null && !selection
            return (
              <motion.button key={m.id} disabled={!fini || valide} onClick={() => { vibrer(10); setChoisi(k) }}
                initial={{ y: 40, opacity: 0, rotateY: -30 }} animate={{ y: selection ? -8 : 0, opacity: eteint ? 0.35 : 1, rotateY: 0, scale: selection ? 1.05 : eteint ? 0.95 : 1 }}
                transition={{ delay: valide ? 0 : 0.08 * k, type: 'spring', stiffness: 260, damping: 20 }}
                className={niveauDe(m) === 3 && arrete ? 'heroique' : undefined}
                style={{ position: 'relative', padding: '10px 7px 12px', borderRadius: 18, textAlign: 'center', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8,
                  background: `linear-gradient(170deg, color-mix(in srgb, ${n.couleur} 26%, #14161b), #0c0d10 70%)`,
                  border: `1.5px solid ${selection ? n.couleur : `color-mix(in srgb, ${n.couleur} 45%, transparent)`}`,
                  boxShadow: selection ? `0 0 26px ${n.couleur}88, 0 10px 30px #000a` : '0 10px 30px #0008' }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.12em', color: n.couleur }}>{n.nom.toUpperCase()}</div>
                <div style={{ color: n.couleur, fontSize: 13, letterSpacing: 2, marginTop: -6 }}>{n.etoiles}</div>
                <Rouleau m={m} arrete={arrete} couleur={n.couleur} />
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: arrete ? 1 : 0, y: arrete ? 0 : 8 }} style={{ visibility: arrete ? 'visible' : 'hidden', minHeight: 70, display: 'flex', flexDirection: 'column', gap: 6, justifyContent: 'space-between' }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.25 }}>{m.titre}</div>
                  <div>
                    <div style={{ display: 'inline-block', padding: '3px 9px', borderRadius: 99, fontWeight: 700, fontSize: 13, background: n.couleur, color: '#0b0c0f' }}>+{n.xp} XP</div>
                    <div className="small muted" style={{ fontSize: 10.5, marginTop: 4 }}>{n.rate} si ratée · <span style={{ color: CATEGORIES[m.categorie] }}>●</span> {m.categorie}</div>
                  </div>
                </motion.div>
              </motion.button>
            )
          })}
        </div>

        <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
          {fini && !valide && (
            <motion.button initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="btn" disabled={choisi == null} onClick={garder}
              style={{ background: choisi != null ? NIVEAUX[niveauDe(options[choisi])].couleur : undefined, color: choisi != null ? '#0b0c0f' : undefined }}>
              {choisi == null ? 'Touche une carte' : `Je relève le défi · +${NIVEAUX[niveauDe(options[choisi])].xp} XP`}
            </motion.button>
          )}
          {!valide && <button className="small muted" style={{ padding: 6 }} onClick={() => { vibrer(6); fermer() }}>Plus tard (elle t'attend dans tes missions du jour)</button>}
        </div>
      </div>
    </motion.div>
  )
}

import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { arsenal, ligneUsage, relanceGratuite } from '../lib/arsenal'
import { aujourdhui } from '../lib/dates'
import type { Donnees, SuiviVie } from '../lib/types'
import { CATEGORIES, idRoulette, NIVEAUX, niveauDe, optionsRoulette, pouvoirActif, rateMission, TOUTES_MISSIONS, usagesPouvoir, xpMission, type Mission } from '../lib/vie'
import { vibrer } from '../lib/vibrer'

/** Pour ouvrir la roulette depuis n'importe où (la ligne 🎰 des missions du jour) */
export const EVENEMENT_ROULETTE = 'garmin-coach-roulette'
export const ouvrirRoulette = () => window.dispatchEvent(new Event(EVENEMENT_ROULETTE))

const SYMBOLES = [...new Set(TOUTES_MISSIONS.map((m) => m.emoji))]
const NEUTRE = '#7c828d'
const PREMIER_ARRET = 1100, ECART = 600   // les rouleaux s'arrêtent l'un après l'autre (ms)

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
        <motion.span key={`fin-${m.id}`} initial={{ y: -50, scale: 0.6 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 13 }}
          style={{ fontSize: 40, filter: `drop-shadow(0 0 10px ${couleur})` }}>{m.emoji}</motion.span>
      ) : (
        <motion.span key={i} initial={{ y: -36, opacity: 0.4 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.06, ease: 'linear' }}
          style={{ fontSize: 36, filter: 'blur(1.2px)' }}>{SYMBOLES[i]}</motion.span>
      )}
    </div>
  )
}

/** 🎰 La roulette du matin : la rareté de chaque carte est tirée au sort (Normale, Rare, Épique, Légendaire), tu en gardes une */
export function Roulette({ d, fermer, sauverSuivi }: { d: Donnees; fermer: () => void; sauverSuivi: (s: SuiviVie) => Promise<void> }) {
  const jour = aujourdhui()
  const options = useMemo(() => optionsRoulette(jour, d), [d, jour])
  const a = useMemo(() => arsenal(d), [d])
  const relances = usagesPouvoir(d, jour, 'relance')
  const gratuite = relanceGratuite(d, jour)
  const double = pouvoirActif(d, jour, 'double')
  const [arrets, setArrets] = useState(0)
  const [choisi, setChoisi] = useState<number | null>(null)
  const [valide, setValide] = useState(false)
  const minuteurs = useRef<number[]>([])
  /** Fait tourner les rouleaux à partir de la carte « depuis » (une 4e carte ne relance pas les 3 autres) */
  const lancer = (depuis = 0) => {
    minuteurs.current.forEach(clearTimeout)
    setArrets(depuis); setChoisi(null)
    vibrer(8)
    minuteurs.current = options.slice(depuis).map((m, k) => window.setTimeout(() => {
      setArrets(depuis + k + 1)
      const n = niveauDe(m)
      vibrer(n === 4 ? [40, 50, 40, 50, 120] : n === 3 ? [30, 40, 60] : 14)
    }, PREMIER_ARRET + k * ECART))
  }
  useEffect(() => { lancer(0); return () => minuteurs.current.forEach(clearTimeout) }, [relances])   // eslint-disable-line react-hooks/exhaustive-deps
  const avant = useRef(options.length)
  useEffect(() => { if (options.length > avant.current) lancer(avant.current); avant.current = options.length }, [options.length])   // eslint-disable-line react-hooks/exhaustive-deps

  const fini = arrets >= options.length
  const enMission = (m: Mission): Mission => ({ ...m, roulette: true })
  const garder = async () => {
    if (choisi == null) return
    const m = options[choisi]
    setValide(true)
    vibrer([20, 60, 20, 60, 80])
    // La rareté est gardée avec le choix (valeur) : elle ne bouge plus, même si tu changes tes talents
    await sauverSuivi({ id: idRoulette(jour), objectif_id: m.id, jour, valeur: niveauDe(m), note: 'roulette' })
    setTimeout(fermer, 1300)
  }
  const utiliser = async (p: 'relance' | 'carte', offert = false) => { vibrer([10, 30, 10]); await sauverSuivi(ligneUsage(d, p, offert)) }
  const peutRelancer = gratuite || a.stock.relance > 0
  const peutCarte = options.length === 3 && a.stock.carte > 0

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'radial-gradient(120% 80% at 50% 20%, #241a0bf0, #050608f7 60%)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)',
        display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 'calc(env(safe-area-inset-top) + 20px) 14px calc(env(safe-area-inset-bottom) + 20px)', overflowY: 'auto' }}>
      <div style={{ maxWidth: 460, width: '100%', margin: '0 auto' }}>
        <motion.div initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} style={{ textAlign: 'center', marginBottom: 18 }}>
          <div style={{ fontSize: 12, letterSpacing: '.3em', color: '#e6c178', fontWeight: 600 }}>ROULETTE DU MATIN</div>
          <div style={{ fontSize: 26, fontWeight: 250, marginTop: 4 }}>{valide ? 'Mission acceptée 🔥' : fini ? 'Choisis ta mission' : 'Ça tourne…'}</div>
          <div className="small muted" style={{ marginTop: 4 }}>Plus elle est rare, plus elle rapporte… et plus elle coûte si tu la rates à minuit.</div>
          {double && <div className="small" style={{ marginTop: 6, color: '#e6c178', fontWeight: 600 }}>⚡ Double XP actif aujourd'hui</div>}
        </motion.div>

        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${options.length === 4 ? 2 : 3}, 1fr)`, gap: 8 }}>
          {options.map((m, k) => {
            const niv = niveauDe(m), n = NIVEAUX[niv], arrete = arrets > k, selection = choisi === k
            const coul = arrete ? n.couleur : NEUTRE
            const eteint = choisi != null && !selection
            return (
              <motion.button key={`${relances}-${m.id}`} disabled={!fini || valide} onClick={() => { vibrer(10); setChoisi(k) }}
                initial={{ y: 40, opacity: 0, rotateY: -30 }} animate={{ y: selection ? -8 : 0, opacity: eteint ? 0.35 : 1, rotateY: 0, scale: selection ? 1.05 : eteint ? 0.95 : 1 }}
                transition={{ delay: valide ? 0 : 0.08 * k, type: 'spring', stiffness: 260, damping: 20 }}
                className={arrete && niv === 4 ? 'carte-legendaire' : arrete && niv === 3 ? 'carte-epique' : undefined}
                style={{ position: 'relative', padding: '10px 7px 12px', borderRadius: 18, textAlign: 'center', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8,
                  background: `linear-gradient(170deg, color-mix(in srgb, ${coul} ${arrete ? 26 : 10}%, #14161b), #0c0d10 70%)`, transition: 'background .4s, border-color .4s',
                  border: `1.5px solid ${selection ? coul : `color-mix(in srgb, ${coul} 45%, transparent)`}`,
                  boxShadow: selection ? `0 0 26px ${coul}88, 0 10px 30px #000a` : '0 10px 30px #0008' }}>
                <motion.div key={arrete ? 'r' : 'q'} initial={arrete ? { scale: 1.6, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 14 }}>
                  <div className={arrete && niv === 4 ? 'or-texte' : undefined} style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.12em', color: coul }}>{arrete ? n.nom.toUpperCase() : '? ? ?'}</div>
                  <div style={{ color: coul, fontSize: 13, letterSpacing: 2, marginTop: 2, minHeight: 17 }}>{arrete ? n.etoiles : ''}</div>
                </motion.div>
                <Rouleau m={m} arrete={arrete} couleur={coul} />
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: arrete ? 1 : 0, y: arrete ? 0 : 8 }} style={{ visibility: arrete ? 'visible' : 'hidden', minHeight: 70, display: 'flex', flexDirection: 'column', gap: 6, justifyContent: 'space-between' }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.25 }}>{m.titre}</div>
                  <div>
                    <div style={{ display: 'inline-block', padding: '3px 9px', borderRadius: 99, fontWeight: 700, fontSize: 13, background: n.couleur, color: '#0b0c0f' }}>+{xpMission(enMission(m), d, jour)} XP</div>
                    <div className="small muted" style={{ fontSize: 10.5, marginTop: 4 }}>−{rateMission(enMission(m), d, jour)} si ratée · <span style={{ color: CATEGORIES[m.categorie] }}>●</span> {m.categorie}</div>
                  </div>
                </motion.div>
              </motion.button>
            )
          })}
        </div>

        <div style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
          {fini && !valide && (peutRelancer || peutCarte) && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              {peutRelancer && <button className="chip" style={{ borderColor: '#5aa9f066', color: '#5aa9f0' }} onClick={() => utiliser('relance', gratuite)}>🔄 {gratuite ? 'Relance offerte' : `Relancer · ${a.stock.relance}`}</button>}
              {peutCarte && <button className="chip" style={{ borderColor: '#3fc9bb66', color: '#3fc9bb' }} onClick={() => utiliser('carte')}>🃏 4e carte · {a.stock.carte}</button>}
            </motion.div>
          )}
          {fini && !valide && (
            <motion.button initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="btn" disabled={choisi == null} onClick={garder}
              style={{ background: choisi != null ? NIVEAUX[niveauDe(options[choisi])].couleur : undefined, color: choisi != null ? '#0b0c0f' : undefined }}>
              {choisi == null ? 'Touche une carte' : `Je relève le défi · +${xpMission(enMission(options[choisi]), d, jour)} XP`}
            </motion.button>
          )}
          {!valide && <button className="small muted" style={{ padding: 6 }} onClick={() => { vibrer(6); fermer() }}>Plus tard (elle t'attend dans tes missions du jour)</button>}
        </div>
      </div>
    </motion.div>
  )
}

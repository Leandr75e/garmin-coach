import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { etapes, minSec, texteCible, type Seance } from '../lib/programme'
import { aujourdhui, nb } from '../lib/dates'
import type { Donnees, Progression, SeanceFaite, SerieFaite } from '../lib/types'
import { vibrer } from '../lib/vibrer'
import { Gemme, Glyphe } from './Glyphe'

export const EN_COURS = 'garmin-coach-seance-en-cours'
export interface SeanceEnCours { seance: Seance; plan: string; debut: string; idx: number; resultats: SerieFaite[] }

// --- Petits "bips" (générés par le téléphone, pas besoin de fichier son)
let audio: AudioContext | null = null
const bip = (freq = 880, duree = 0.12) => {
  try {
    audio ??= new AudioContext()
    const o = audio.createOscillator(), g = audio.createGain()
    o.frequency.value = freq; o.connect(g); g.connect(audio.destination)
    g.gain.setValueAtTime(0.25, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duree)
    o.start(); o.stop(audio.currentTime + duree)
  } catch { /* pas de son disponible */ }
}

function Cercle({ part, taille = 230, couleur, actif = false, children }: { part: number; taille?: number; couleur: string; actif?: boolean; children: React.ReactNode }) {
  const ep = 6, r = (taille - ep) / 2, c = 2 * Math.PI * r
  return (
    <div style={{ position: 'relative', width: taille, height: taille, margin: '0 auto' }}>
      {/* Couronne d'éclipse : tourne vite quand le chrono tourne */}
      <div className="couronne" style={{ inset: -20, animationDuration: actif ? '3s' : '18s', opacity: actif ? 0.85 : 0.45, '--c1': couleur, '--c2': couleur, '--c3': couleur } as React.CSSProperties} />
      <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: 'var(--bg)' }} />
      <svg width={taille} height={taille} style={{ transform: 'rotate(-90deg)', position: 'relative', filter: `drop-shadow(0 0 6px ${couleur})` }}>
        <circle cx={taille / 2} cy={taille / 2} r={r} fill="none" stroke="rgba(255,255,255,.06)" strokeWidth={ep} />
        <circle cx={taille / 2} cy={taille / 2} r={r} fill="none" stroke={couleur} strokeWidth={ep} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, part)))} style={{ transition: 'stroke-dashoffset .25s linear' }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>{children}</div>
    </div>
  )
}

export function ModeSeance({ depart, d, fermer, enregistrer }: {
  depart: SeanceEnCours; d: Donnees; fermer: () => void
  enregistrer: (s: SeanceFaite, carnet: Progression[]) => Promise<void>
}) {
  const [etat, setEtat] = useState<SeanceEnCours>(depart)
  const liste = useMemo(() => etapes(etat.seance), [etat.seance])
  const fini = etat.idx >= liste.length
  const etape = liste[Math.min(etat.idx, liste.length - 1)]
  const [repos, setRepos] = useState<number | null>(null)      // heure de fin du repos (ms)
  const [chrono, setChrono] = useState<number | null>(null)    // heure de départ du chrono (ms)
  const [valeur, setValeur] = useState(etape.exo.cible[0])
  const [maintenant, setMaintenant] = useState(Date.now())
  const dernierBip = useRef(0)

  // Garde la séance en mémoire (si l'app se ferme, tu la reprends où tu en étais)
  useEffect(() => { try { localStorage.setItem(EN_COURS, JSON.stringify(etat)) } catch { /* plein */ } }, [etat])

  // Empêche l'écran de se mettre en veille pendant la séance
  useEffect(() => {
    let verrou: { release: () => Promise<void> } | null = null
    const demander = () => (navigator as any).wakeLock?.request('screen').then((v: any) => (verrou = v)).catch(() => {})
    demander()
    const auRetour = () => document.visibilityState === 'visible' && demander()
    document.addEventListener('visibilitychange', auRetour)
    return () => { verrou?.release(); document.removeEventListener('visibilitychange', auRetour) }
  }, [])

  useEffect(() => {
    const t = setInterval(() => setMaintenant(Date.now()), 200)
    return () => clearInterval(t)
  }, [])

  // Fin du repos : 3 petits bips puis un long
  useEffect(() => {
    if (repos == null) return
    const reste = Math.ceil((repos - maintenant) / 1000)
    if (reste <= 3 && reste > 0 && dernierBip.current !== reste) { dernierBip.current = reste; bip(660) }
    if (reste <= 0) { bip(990, 0.4); vibrer([200, 100, 200]); dernierBip.current = 0; setRepos(null) }
  }, [maintenant, repos])

  const valider = () => {
    const v = chrono != null ? Math.round((Date.now() - chrono) / 1000) : valeur
    setChrono(null)
    vibrer(15)
    const res: SerieFaite = { exo: etape.exo.id, nom: etape.exo.nom, serie: etape.serie, bras: etape.bras, valeur: v, unite: etape.exo.unite }
    const suivant = etat.idx + 1
    setEtat((x) => ({ ...x, idx: suivant, resultats: [...x.resultats, res] }))
    if (suivant < liste.length) {
      setValeur(liste[suivant].exo.cible[0])
      if (etape.exo.repos > 0) setRepos(Date.now() + etape.exo.repos * 1000)
    }
  }
  const passerExercice = () => {
    let i = etat.idx
    while (i < liste.length && liste[i].exo.id === etape.exo.id) i++
    setEtat((x) => ({ ...x, idx: i })); setRepos(null); setChrono(null)
    if (i < liste.length) setValeur(liste[i].exo.cible[0])
  }
  const quitter = () => {
    if (confirm('Quitter la séance ? Elle ne sera pas enregistrée.')) {
      try { localStorage.removeItem(EN_COURS) } catch { /* rien */ }
      fermer()
    }
  }

  const exoSuivant = liste[etat.idx]
  const progression = etat.idx / liste.length

  return (
    <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 300, damping: 34 }}
      style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'var(--bg)', overflowY: 'auto' }}>
      <div className="aurore" aria-hidden />
      <div className="app" style={{ paddingBottom: 40 }}>
        <div className="row" style={{ marginBottom: 10 }}>
          <span className="small muted">{etat.seance.nom}</span>
          {!fini && <button className="chip" onClick={quitter}>✕</button>}
        </div>
        <div style={{ height: 3, borderRadius: 9, background: 'var(--card-2)', overflow: 'hidden', marginBottom: 20 }}>
          <motion.div animate={{ width: `${progression * 100}%` }} style={{ height: '100%', background: 'var(--accent)', borderRadius: 9 }} />
        </div>

        {fini ? (
          <Recap etat={etat} d={d} enregistrer={enregistrer} fermer={fermer} />
        ) : repos != null ? (
          <motion.div key="repos" initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ textAlign: 'center' }}>
            <div className="section-title" style={{ marginTop: 10 }}>Repos</div>
            <Cercle actif part={(repos - maintenant) / 1000 / Math.max(1, liste[etat.idx - 1]?.exo.repos ?? 1)} couleur="var(--blue)">
              <div>
                <div style={{ fontSize: 56, fontWeight: 250, fontVariantNumeric: 'tabular-nums' }}>
                  {(() => { const t = Math.ceil(Math.max(0, repos - maintenant) / 1000); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` })()}
                </div>
                <div className="muted small">respire, relâche les avant-bras</div>
              </div>
            </Cercle>
            <div className="row" style={{ marginTop: 22, gap: 10 }}>
              <button className="btn ghost" onClick={() => setRepos((r) => (r ?? Date.now()) + 30000)}>+30 s</button>
              <button className="btn" onClick={() => { vibrer(); setRepos(null) }}>Passer le repos</button>
            </div>
            {exoSuivant && (
              <div className="card" style={{ marginTop: 22, textAlign: 'left' }}>
                <div className="small muted">À suivre</div>
                <strong>{exoSuivant.exo.nom}</strong>
                <div className="small muted">Série {exoSuivant.serie}/{exoSuivant.exo.series}{exoSuivant.bras ? ` · bras ${exoSuivant.bras}` : ''} · {texteCible(exoSuivant.exo)}</div>
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div key={etat.idx} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }}>
            <h2 style={{ fontSize: 28, fontWeight: 200, margin: '0 0 6px', letterSpacing: '-0.02em' }}>{etape.exo.nom}</h2>
            <div className="chips" style={{ marginBottom: 14 }}>
              <span className="badge">Série {etape.serie}/{etape.exo.series}</span>
              {etape.bras && <span className="badge" style={{ color: 'var(--text)' }}>{etape.bras === 'gauche' ? 'Bras gauche' : 'Bras droit'}</span>}
              <span className="badge">{texteCible(etape.exo)}</span>
              <span className="badge">repos {minSec(etape.exo.repos)}</span>
            </div>
            <p className="small muted" style={{ lineHeight: 1.5, marginTop: 0 }}>{etape.exo.consigne}</p>

            {etape.exo.unite === 's' ? (
              <div style={{ textAlign: 'center', marginTop: 10 }}>
                <motion.button whileTap={{ scale: 0.96 }} onClick={() => { bip(chrono ? 520 : 880); vibrer(20); chrono ? valider() : setChrono(Date.now()) }}>
                  <Cercle actif={!!chrono} part={chrono ? ((maintenant - chrono) / 1000) / etape.exo.cible[1] : 0} couleur={chrono && (maintenant - chrono) / 1000 >= etape.exo.cible[0] ? 'var(--green)' : 'var(--yellow)'}>
                    <div>
                      <div style={{ fontSize: 64, fontWeight: 250, fontVariantNumeric: 'tabular-nums' }}>{chrono ? ((maintenant - chrono) / 1000).toFixed(1).replace('.', ',') : '0'}</div>
                      <div className="muted small">{chrono ? 'touche pour arrêter' : 'touche pour démarrer'}</div>
                    </div>
                  </Cercle>
                </motion.button>
                {!chrono && (
                  <div className="small muted" style={{ marginTop: 14 }}>
                    ou note le temps à la main :{' '}
                    <span className="stepper" style={{ display: 'inline-flex', verticalAlign: 'middle' }}>
                      <button onClick={() => setValeur((v) => Math.max(0, v - 1))}>−</button><span className="n">{valeur}</span><button onClick={() => setValeur((v) => v + 1)}>+</button>
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div style={{ textAlign: 'center', margin: '26px 0' }}>
                <div className="stepper" style={{ justifyContent: 'center', gap: 26 }}>
                  <button style={{ width: 64, height: 64, fontSize: 28, borderRadius: 20 }} onClick={() => { vibrer(5); setValeur((v) => Math.max(0, v - 1)) }}>−</button>
                  <span style={{ fontSize: 72, fontWeight: 250, minWidth: 80 }}>{valeur}</span>
                  <button style={{ width: 64, height: 64, fontSize: 28, borderRadius: 20 }} onClick={() => { vibrer(5); setValeur((v) => v + 1) }}>+</button>
                </div>
                <div className="muted small">{etape.exo.unite === 'essais' ? 'essais réussis' : 'répétitions faites'}</div>
              </div>
            )}
            {(etape.exo.unite !== 's' || !chrono) && (
              <motion.button className="btn" style={{ marginTop: 18 }} whileTap={{ scale: 0.97 }} onClick={valider}>Série faite</motion.button>
            )}
            <button className="small muted" style={{ display: 'block', margin: '16px auto 0' }} onClick={passerExercice}>Passer cet exercice</button>
          </motion.div>
        )}
      </div>
    </motion.div>
  )
}

function Recap({ etat, d, enregistrer, fermer }: { etat: SeanceEnCours; d: Donnees; enregistrer: (s: SeanceFaite, c: Progression[]) => Promise<void>; fermer: () => void }) {
  const [rpe, setRpe] = useState(7)
  const [note, setNote] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const duree = Math.round((Date.now() - new Date(etat.debut).getTime()) / 60000)
  const prevues = etapes(etat.seance).length
  const tempsMaintien = etat.resultats.filter((r) => r.unite === 's').reduce((t, r) => t + r.valeur, 0)
  const reps = etat.resultats.filter((r) => r.unite !== 's').reduce((t, r) => t + r.valeur, 0)

  // Meilleur résultat de chaque exercice relié au carnet, comparé à ton record
  const carnet: (Progression & { record: number | null })[] = []
  for (const exo of etat.seance.exercices.filter((e) => e.carnet)) {
    for (const bras of exo.parBras ? (['gauche', 'droit'] as const) : [null]) {
      const series = etat.resultats.filter((r) => r.exo === exo.id && r.bras === bras)
      if (!series.length) continue
      const nom = bras ? `${exo.carnet} bras ${bras}` : exo.carnet!
      const meilleur = Math.max(...series.map((r) => r.valeur))
      const avant = d.progression.filter((p) => p.exercice === nom)
      if (meilleur > 0) carnet.push({ jour: aujourdhui(), exercice: nom, valeur: meilleur, unite: exo.unite === 's' ? 's' : 'reps', note: 'auto (mode séance)',
        record: avant.length ? Math.max(...avant.map((p) => p.valeur)) : null })
    }
  }
  const records = carnet.filter((c) => c.record != null && c.valeur > c.record)
  useEffect(() => { if (records.length) vibrer([20, 60, 20, 60, 60]) }, [records.length])

  const terminer = async () => {
    setEnvoi(true)
    try {
      await enregistrer({
        id: crypto.randomUUID(), jour: aujourdhui(), cle: etat.seance.cle, nom: etat.seance.nom, plan: etat.plan,
        debut: etat.debut, duree_min: duree, rpe, note, details: JSON.stringify(etat.resultats),
      }, carnet.map(({ record: _r, ...p }) => p))
      try { localStorage.removeItem(EN_COURS) } catch { /* rien */ }
      fermer()
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
      <div style={{ textAlign: 'center', marginBottom: 18 }}>
        <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', delay: 0.1 }} style={{ width: 'fit-content', margin: '0 auto' }}>
          <Gemme couleur={records.length ? '#e6c178' : 'var(--accent)'} taille={116} anime>{records.length ? '🏆' : '💪'}</Gemme>
        </motion.div>
        <h2 style={{ fontSize: 30, fontWeight: 200, letterSpacing: '-.02em', margin: '10px 0 2px' }}>Séance terminée</h2>
        <div className="muted">{etat.seance.nom}</div>
      </div>
      <div className="grid2">
        <div className="metric"><div className="label">Durée</div><div className="value">{duree}<small>min</small></div></div>
        <div className="metric"><div className="label">Séries</div><div className="value">{etat.resultats.length}<small>/ {prevues}</small></div></div>
        <div className="metric"><div className="label">Temps en maintien</div><div className="value">{minSec(tempsMaintien)}</div></div>
        <div className="metric"><div className="label">Reps & essais</div><div className="value">{reps}</div></div>
      </div>

      {records.map((r) => (
        <motion.div key={r.exercice} className="advice" style={{ marginTop: 10, borderColor: '#e6c17840', background: 'linear-gradient(150deg, #e6c17814, transparent 70%), var(--card)' }}
          initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}>
          <Glyphe nom="trophee" couleur="var(--yellow)" taille={20} /><span>Nouveau record en <strong>{r.exercice}</strong> : {nb(r.valeur)} {r.unite} (ancien : {nb(r.record)})</span>
        </motion.div>
      ))}

      <div className="section-title">Détail</div>
      <div className="card">
        {etat.seance.exercices.map((exo) => {
          const s = etat.resultats.filter((r) => r.exo === exo.id)
          if (!s.length) return <div key={exo.id} className="row small muted" style={{ padding: '5px 0' }}><span>{exo.nom}</span><span>passé</span></div>
          return (
            <div key={exo.id} style={{ padding: '6px 0' }}>
              <div className="small"><strong>{exo.nom}</strong></div>
              <div className="small muted">{s.map((r) => `${r.bras ? (r.bras === 'gauche' ? 'G' : 'D') + ' ' : ''}${r.valeur}${r.unite === 's' ? ' s' : ''}`).join(' · ')}</div>
            </div>
          )
        })}
      </div>

      <div className="card" style={{ marginTop: 10 }}>
        <div className="q-label" style={{ marginTop: 0 }}>Effort ressenti <span style={{ fontWeight: 600, color: rpe <= 4 ? 'var(--green)' : rpe <= 7 ? 'var(--yellow)' : 'var(--red)' }}>{rpe}/10</span></div>
        <input type="range" min={1} max={10} value={rpe} onChange={(e) => setRpe(+e.target.value)} />
        <input className="field" style={{ marginTop: 12 }} placeholder="Sensations, douleurs, notes…" value={note} onChange={(e) => setNote(e.target.value)} />
        {carnet.length > 0 && <p className="small muted" style={{ marginBottom: 0 }}>{carnet.length} résultat{carnet.length > 1 ? 's' : ''} ajouté{carnet.length > 1 ? 's' : ''} au carnet automatiquement.</p>}
      </div>
      <motion.button className="btn" style={{ marginTop: 14 }} whileTap={{ scale: 0.97 }} disabled={envoi} onClick={terminer}>
        {envoi ? 'Enregistrement…' : 'Enregistrer la séance'}
      </motion.button>
    </motion.div>
  )
}


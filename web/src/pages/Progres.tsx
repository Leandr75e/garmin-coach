import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { aujourdhui, dateCourte } from '../lib/dates'
import { vibrer } from '../lib/vibrer'
import type { Donnees, Progression } from '../lib/types'

const EXERCICES: Record<string, string> = {
  'Straddle planche': 's', 'Full planche': 's', 'Tuck / adv. tuck planche': 's',
  'OAHS bras gauche': 's', 'OAHS bras droit': 's', 'Handstand libre': 's',
  "HSPU d'affilée": 'reps', 'HSPU 90°': 'reps',
}

function Confettis() {
  const couleurs = ['#16c784', '#f5c518', '#4ea1ff', '#a371f7', '#ff4d4f']
  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 40, overflow: 'hidden' }}>
      {Array.from({ length: 60 }, (_, i) => (
        <motion.div key={i}
          initial={{ x: '50vw', y: '45vh', scale: 0, rotate: 0 }}
          animate={{ x: `${Math.random() * 100}vw`, y: `${Math.random() * 100 + 20}vh`, scale: 1, rotate: Math.random() * 720 }}
          transition={{ duration: 1.4 + Math.random(), ease: 'easeOut' }}
          style={{ position: 'absolute', width: 8, height: 12, borderRadius: 2, background: couleurs[i % couleurs.length] }} />
      ))}
    </div>
  )
}

export function Progres({ d, enregistrer }: { d: Donnees; enregistrer: (p: Progression) => Promise<void> }) {
  const exercices = useMemo(() => {
    const e = { ...EXERCICES }
    d.progression.forEach((p) => { e[p.exercice] ??= p.unite })
    return e
  }, [d.progression])
  const [exo, setExo] = useState(Object.keys(exercices)[0])
  const [nouveau, setNouveau] = useState('')
  const [uniteNouv, setUniteNouv] = useState('s')
  const [valeur, setValeur] = useState('')
  const [jour, setJour] = useState(aujourdhui())
  const [note, setNote] = useState('')
  const [fete, setFete] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)

  const estNouveau = exo === '+'
  const nom = estNouveau ? nouveau.trim() : exo
  const unite = estNouveau ? uniteNouv : exercices[exo]

  const valider = async () => {
    const v = parseFloat(valeur.replace(',', '.'))
    if (!nom || !(v > 0)) return
    const historique = d.progression.filter((p) => p.exercice === nom)
    const memeJour = historique.find((p) => p.jour === jour)
    const record = Math.max(0, ...historique.map((p) => p.valeur))
    setEnvoi(true)
    try {
      // Si cet exercice est déjà noté ce jour-là, on garde le meilleur des deux
      await enregistrer({ jour, exercice: nom, valeur: Math.max(v, memeJour?.valeur ?? 0), unite, note })
      setValeur(''); setNote('')
      if (historique.length && v > record) {
        vibrer([20, 60, 20, 60, 60])
        setFete(`Nouveau record : ${v} ${unite} !`)
        setTimeout(() => setFete(null), 2600)
      }
    } finally {
      setEnvoi(false)
    }
  }

  const groupes = Object.entries(
    d.progression.reduce<Record<string, Progression[]>>((acc, p) => ((acc[p.exercice] ??= []).push(p), acc), {}),
  ).map(([ex, l]) => [ex, l.sort((a, b) => a.jour.localeCompare(b.jour))] as const)

  return (
    <div>
      <AnimatePresence>{fete && <><Confettis /><motion.div className="toast" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>🏆 {fete}</motion.div></>}</AnimatePresence>
      <h1 className="page-title">Progrès</h1>
      <div className="page-sub">Ton carnet de calisthénie</div>

      <div className="card">
        <div className="chips">
          {Object.keys(exercices).map((e) => <button key={e} className={`chip ${exo === e ? 'on' : ''}`} onClick={() => setExo(e)}>{e}</button>)}
          <button className={`chip ${estNouveau ? 'on' : ''}`} onClick={() => setExo('+')}>➕ Autre</button>
        </div>
        {estNouveau && (
          <div className="row" style={{ marginTop: 12 }}>
            <input className="field" placeholder="Nom de l'exercice" value={nouveau} onChange={(e) => setNouveau(e.target.value)} />
            <div className="seg">{['s', 'reps', 'kg'].map((u) => <button key={u} className={uniteNouv === u ? 'on' : ''} onClick={() => setUniteNouv(u)}>{u}</button>)}</div>
          </div>
        )}
        <div className="row" style={{ marginTop: 12 }}>
          <input className="field" inputMode="decimal" placeholder={`Meilleur résultat (${unite})`} value={valeur} onChange={(e) => setValeur(e.target.value)} />
          <input className="field" type="date" value={jour} max={aujourdhui()} onChange={(e) => setJour(e.target.value)} style={{ maxWidth: 160 }} />
        </div>
        <input className="field" style={{ marginTop: 10 }} placeholder="Note (élastique, bonne forme…)" value={note} onChange={(e) => setNote(e.target.value)} />
        <motion.button className="btn" style={{ marginTop: 12 }} whileTap={{ scale: 0.97 }} disabled={envoi || !nom || !valeur} onClick={valider}>
          {envoi ? 'Enregistrement…' : 'Enregistrer'}
        </motion.button>
      </div>

      {groupes.length === 0 && <p className="muted small" style={{ marginTop: 16 }}>Note tes meilleurs résultats : tu verras ta courbe et tes records ici.</p>}
      {groupes.map(([ex, liste], i) => {
        const record = Math.max(...liste.map((p) => p.valeur))
        const gain = record - liste[0].valeur
        return (
          <motion.div key={ex} className="card" style={{ marginTop: 10 }} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <div className="row">
              <strong>{ex}</strong>
              <span style={{ fontWeight: 800, fontSize: 20, color: 'var(--green)' }}>{record} <span className="small muted">{liste[0].unite}</span></span>
            </div>
            <div className="small muted">
              {liste.length} séance{liste.length > 1 ? 's' : ''} notée{liste.length > 1 ? 's' : ''}
              {liste.length > 1 && gain > 0 && <> · <span className="good">+{gain} {liste[0].unite}</span> depuis le {dateCourte(liste[0].jour)}</>}
            </div>
            {liste.length > 1 && (
              <ResponsiveContainer width="100%" height={110}>
                <AreaChart data={liste} margin={{ top: 10, right: 4, left: 4, bottom: 0 }}>
                  <defs><linearGradient id={`p${i}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#16c784" stopOpacity={0.4} /><stop offset="100%" stopColor="#16c784" stopOpacity={0} /></linearGradient></defs>
                  <XAxis dataKey="jour" hide /><YAxis hide domain={['dataMin - 1', 'dataMax + 1']} />
                  <Tooltip contentStyle={{ background: '#18202a', border: '1px solid #222c38', borderRadius: 12 }} labelFormatter={(l) => dateCourte(String(l))} />
                  <Area type="monotone" dataKey="valeur" name={liste[0].unite} stroke="#16c784" strokeWidth={2.5} fill={`url(#p${i})`} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </motion.div>
        )
      })}
    </div>
  )
}

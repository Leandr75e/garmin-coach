import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Anneau } from '../components/Anneau'
import { Fiche } from '../components/Fiche'
import { aujourdhui, dateCourte, decaler, lundi, nb } from '../lib/dates'
import { badges, profil, quetes } from '../lib/gamification'
import { dansCombien, etatObjectif, moisAnnee, OBJECTIFS, predictionMarathon, type EtatObjectif } from '../lib/objectifs'
import type { Donnees, Progression } from '../lib/types'
import { vibrer } from '../lib/vibrer'

const EXERCICES: Record<string, string> = {
  'Straddle planche': 's', 'Full planche': 's', 'Half-lay planche': 's', 'Tuck / adv. tuck planche': 's',
  'OAH straddle bras gauche': 's', 'OAH straddle bras droit': 's', 'OAH candlestick bras gauche': 's', 'OAH candlestick bras droit': 's',
  "HSPU d'affilée": 'reps',
}
const VUS = 'garmin-coach-paliers-vus'
const t = (jour: string) => new Date(jour + 'T12:00').getTime()

function Confettis() {
  const couleurs = ['#16c784', '#f5c518', '#4ea1ff', '#a371f7', '#ff4d4f']
  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 70, overflow: 'hidden' }}>
      {Array.from({ length: 70 }, (_, i) => (
        <motion.div key={i} initial={{ x: '50vw', y: '40vh', scale: 0, rotate: 0 }}
          animate={{ x: `${Math.random() * 100}vw`, y: `${Math.random() * 100 + 20}vh`, scale: 1, rotate: Math.random() * 720 }}
          transition={{ duration: 1.4 + Math.random(), ease: 'easeOut' }}
          style={{ position: 'absolute', width: 8, height: 12, borderRadius: 2, background: couleurs[i % couleurs.length] }} />
      ))}
    </div>
  )
}

function BarreAnimee({ part, couleur, hauteur = 10, delai = 0 }: { part: number; couleur: string; hauteur?: number; delai?: number }) {
  return (
    <div style={{ height: hauteur, borderRadius: 99, background: 'var(--card-2)', overflow: 'hidden' }}>
      <motion.div initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(1, part)) * 100}%` }} transition={{ delay: delai, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        style={{ height: '100%', borderRadius: 99, background: `linear-gradient(90deg, color-mix(in srgb, ${couleur} 55%, transparent), ${couleur})` }} />
    </div>
  )
}

/* ---------- Carte niveau / XP ---------- */
function CarteNiveau({ d }: { d: Donnees }) {
  const p = profil(d)
  const r = 34, c = 2 * Math.PI * r
  return (
    <motion.div className="card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      style={{ background: 'linear-gradient(135deg, #1a1f3a, var(--card) 70%)', borderColor: '#2b3260' }}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
        <div style={{ position: 'relative', width: 80, height: 80, flex: 'none' }}>
          <svg width={80} height={80} style={{ transform: 'rotate(-90deg)' }}>
            <circle cx={40} cy={40} r={r} fill="none" stroke="#2b3260" strokeWidth={7} />
            <motion.circle cx={40} cy={40} r={r} fill="none" stroke="#a371f7" strokeWidth={7} strokeLinecap="round" strokeDasharray={c}
              initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - p.part) }} transition={{ duration: 1.2, delay: 0.2 }} />
          </svg>
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
            <div><div style={{ fontSize: 10, color: 'var(--muted)', letterSpacing: '.1em' }}>NIV.</div><div style={{ fontSize: 28, fontWeight: 800, lineHeight: 1 }}>{p.niveau}</div></div>
          </div>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 800, fontSize: 18 }}>{p.titre}</div>
          <div className="small muted" style={{ margin: '2px 0 8px' }}>{p.xp} XP · encore {p.reste} XP pour le niveau {p.niveau + 1}</div>
          <BarreAnimee part={p.part} couleur="#a371f7" hauteur={8} delai={0.3} />
        </div>
      </div>
      <div className="grid2" style={{ gridTemplateColumns: 'repeat(4, 1fr)', marginTop: 14, gap: 6, textAlign: 'center' }}>
        {[['💪', p.seances, 'séances'], ['🏃', Math.round(p.km), 'km'], ['🏆', p.records, 'records'], ['🚩', p.paliers, 'paliers']].map(([e, v, l]) => (
          <div key={l as string}><div style={{ fontWeight: 800, fontSize: 18 }}>{e} {v}</div><div className="small muted">{l}</div></div>
        ))}
      </div>
    </motion.div>
  )
}

/* ---------- Graphique d'évolution + projection ---------- */
function GraphiqueObjectif({ e }: { e: EtatObjectif }) {
  const c = e.courant
  if (!c) return null
  const pts = e.serie.map((p) => ({ t: t(p.jour), valeur: p.valeur }))
  if (!pts.length) return <p className="small muted" style={{ margin: '8px 0' }}>Note un premier résultat pour voir ta courbe et ta projection.</p>
  const dernier = pts.at(-1)!
  const donnees: { t: number; valeur?: number; projection?: number }[] = [...pts]
  if (e.etaCourant) {
    donnees[donnees.length - 1] = { ...dernier, projection: dernier.valeur }
    if (dernier.t < t(aujourdhui())) donnees.push({ t: t(aujourdhui()), projection: dernier.valeur })
    donnees.push({ t: t(e.etaCourant), projection: c.palier.seuil })
  }
  return (
    <div style={{ margin: '6px -8px 0 -14px' }}>
      <ResponsiveContainer width="100%" height={170}>
        <ComposedChart data={donnees} margin={{ top: 16, right: 14, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#1c2530" />
          <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} stroke="#5b6776" fontSize={11} tickLine={false} axisLine={false}
            tickFormatter={(x) => dateCourte(new Date(x).toISOString().slice(0, 10))} minTickGap={30} />
          <YAxis stroke="#5b6776" fontSize={11} tickLine={false} axisLine={false} width={34} domain={[0, (m: number) => Math.ceil(Math.max(m, c.palier.seuil) * 1.15)]} allowDecimals={false} />
          <Tooltip contentStyle={{ background: '#18202a', border: '1px solid #222c38', borderRadius: 12, fontSize: 13 }}
            labelFormatter={(x) => dateCourte(new Date(Number(x)).toISOString().slice(0, 10))} />
          <ReferenceLine y={c.palier.seuil} stroke={e.objectif.couleur} strokeDasharray="4 4" strokeOpacity={0.7}
            label={{ value: `🚩 ${c.palier.nom}`, position: 'insideTopLeft', fill: e.objectif.couleur, fontSize: 11 }} />
          <Line dataKey="valeur" name={c.palier.unite} stroke={e.objectif.couleur} strokeWidth={2.5} dot={{ r: 3 }} connectNulls isAnimationActive />
          <Line dataKey="projection" name="projection" stroke={e.objectif.couleur} strokeOpacity={0.5} strokeDasharray="6 5" strokeWidth={2} dot={false} connectNulls />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

/* ---------- Chemin des paliers ---------- */
function Chemin({ e }: { e: EtatObjectif }) {
  const coul = e.objectif.couleur
  return (
    <div style={{ position: 'relative', paddingLeft: 6 }}>
      {e.paliers.map((p, i) => {
        const courant = e.courant?.palier.id === p.palier.id
        const final = i === e.paliers.length - 1
        return (
          <motion.div key={p.palier.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.06 }}
            style={{ display: 'flex', gap: 14, position: 'relative', paddingBottom: final ? 0 : 18 }}>
            {!final && <div style={{ position: 'absolute', left: 15, top: 32, bottom: 0, width: 2, background: p.atteint ? coul : 'var(--line)' }} />}
            <div style={{ position: 'relative', width: 32, height: 32, flex: 'none' }}>
              {courant && <motion.div animate={{ scale: [1, 1.5], opacity: [0.6, 0] }} transition={{ repeat: Infinity, duration: 1.6 }}
                style={{ position: 'absolute', inset: 0, borderRadius: 99, background: coul }} />}
              <div style={{ position: 'absolute', inset: 0, borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 15, fontWeight: 800,
                background: p.atteint ? coul : courant ? 'var(--card-2)' : 'var(--card)', color: p.atteint ? '#06130c' : 'var(--muted)',
                border: `2px solid ${p.atteint || courant ? coul : 'var(--line)'}`, boxShadow: p.atteint ? `0 0 14px ${coul}66` : 'none' }}>
                {p.atteint ? '✓' : final ? '🏆' : courant ? i + 1 : '🔒'}
              </div>
            </div>
            <div style={{ flex: 1, minWidth: 0, paddingTop: 4, opacity: !p.atteint && !courant ? 0.5 : 1 }}>
              <div className="row">
                <strong style={{ fontSize: final ? 16 : 15 }}>{p.palier.nom}</strong>
                <span className="small muted">{p.atteint ? (p.le ? `le ${dateCourte(p.le)}` : 'acquis') : `${nb(p.actuel, p.palier.unite === 'km' ? 1 : 0)} / ${nb(p.palier.seuil, p.palier.unite === 'km' ? 1 : 0)} ${p.palier.unite}`}</span>
              </div>
              {courant && <div style={{ marginTop: 8 }}><BarreAnimee part={p.part} couleur={coul} delai={0.4} /></div>}
              {courant && e.etaCourant && <div className="small muted" style={{ marginTop: 6 }}>⏳ estimé dans {dansCombien(e.etaCourant)}</div>}
            </div>
          </motion.div>
        )
      })}
    </div>
  )
}

/* ---------- Kilomètres par semaine (marathon) ---------- */
function KmSemaines({ d }: { d: Donnees }) {
  const l = lundi(aujourdhui())
  const donnees = Array.from({ length: 10 }, (_, i) => {
    const debut = decaler(l, -7 * (9 - i)), fin = decaler(debut, 7)
    return { jour: debut, km: Math.round(d.activites.filter((a) => a.type === 'running' && a.jour >= debut && a.jour < fin).reduce((s, a) => s + (a.distance_km ?? 0), 0) * 10) / 10 }
  })
  return (
    <div style={{ margin: '0 -8px 0 -14px' }}>
      <div className="small muted" style={{ margin: '0 0 4px 14px' }}>Kilomètres par semaine</div>
      <ResponsiveContainer width="100%" height={120}>
        <BarChart data={donnees} margin={{ top: 4, right: 14, left: 0, bottom: 0 }}>
          <XAxis dataKey="jour" tickFormatter={dateCourte} stroke="#5b6776" fontSize={10} tickLine={false} axisLine={false} minTickGap={20} />
          <YAxis stroke="#5b6776" fontSize={10} tickLine={false} axisLine={false} width={34} />
          <Tooltip contentStyle={{ background: '#18202a', border: '1px solid #222c38', borderRadius: 12, fontSize: 13 }} labelFormatter={(x) => `Semaine du ${dateCourte(String(x))}`} cursor={{ fill: '#ffffff08' }} />
          <Bar dataKey="km" fill="#4ea1ff" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/* ---------- Point de départ (si aucun résultat) ---------- */
function PointDeDepart({ enregistrer }: { enregistrer: (p: Progression[]) => Promise<void> }) {
  const [v, setV] = useState<Record<string, number>>({
    'Straddle planche': 5, 'Full planche': 0, 'OAH straddle bras gauche': 10, 'OAH straddle bras droit': 10,
    'OAH candlestick bras gauche': 0, 'OAH candlestick bras droit': 0,
  })
  const [envoi, setEnvoi] = useState(false)
  return (
    <motion.div className="card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} style={{ borderColor: '#4d4214', marginTop: 12 }}>
      <strong>📍 Ton point de départ</strong>
      <p className="small muted" style={{ margin: '4px 0 12px' }}>Indique ton niveau actuel (meilleur temps propre) pour lancer tes objectifs. J'ai pré-rempli avec ce que tu m'as dit.</p>
      {Object.keys(v).map((k) => (
        <div key={k} className="row" style={{ padding: '6px 0' }}>
          <span className="small">{k}</span>
          <div className="stepper">
            <button onClick={() => setV((x) => ({ ...x, [k]: Math.max(0, x[k] - 1) }))}>−</button>
            <span className="n" style={{ fontSize: 18 }}>{v[k]}<span className="small muted"> s</span></span>
            <button onClick={() => setV((x) => ({ ...x, [k]: x[k] + 1 }))}>+</button>
          </div>
        </div>
      ))}
      <button className="btn" style={{ marginTop: 10 }} disabled={envoi} onClick={async () => {
        setEnvoi(true)
        try {
          await enregistrer(Object.entries(v).filter(([, x]) => x > 0).map(([exercice, valeur]) => ({ jour: aujourdhui(), exercice, valeur, unite: 's', note: 'point de départ' })))
        } finally { setEnvoi(false) }
      }}>{envoi ? 'Enregistrement…' : 'Lancer mes objectifs 🚀'}</button>
    </motion.div>
  )
}

/* ---------- Formulaire du carnet ---------- */
function FormulaireCarnet({ d, enregistrer, fini }: { d: Donnees; enregistrer: (p: Progression) => Promise<void>; fini: () => void }) {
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
  const [envoi, setEnvoi] = useState(false)
  const estNouveau = exo === '+'
  const nom = estNouveau ? nouveau.trim() : exo
  const unite = estNouveau ? uniteNouv : exercices[exo]
  return (
    <div>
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
      <motion.button className="btn" style={{ marginTop: 12 }} whileTap={{ scale: 0.97 }} disabled={envoi || !nom || !valeur}
        onClick={async () => {
          const v = parseFloat(valeur.replace(',', '.'))
          if (!nom || !(v > 0)) return
          const memeJour = d.progression.find((p) => p.exercice === nom && p.jour === jour)
          setEnvoi(true)
          try {
            await enregistrer({ jour, exercice: nom, valeur: Math.max(v, memeJour?.valeur ?? 0), unite, note })
            setValeur(''); setNote(''); fini()
          } finally { setEnvoi(false) }
        }}>
        {envoi ? 'Enregistrement…' : 'Enregistrer'}
      </motion.button>
    </div>
  )
}

/* =========================================================================== */
export function Progres({ d, enregistrer }: { d: Donnees; enregistrer: (p: Progression) => Promise<void> }) {
  const etats = useMemo(() => OBJECTIFS.map((o) => etatObjectif(d, o)), [d])
  const [choix, setChoix] = useState(0)
  const [fete, setFete] = useState<string | null>(null)
  const [carnetOuvert, setCarnetOuvert] = useState(false)
  const e = etats[choix]
  const o = e.objectif
  const prediction = o.id === 'marathon' ? predictionMarathon(d) : null
  const sansDepart = !d.progression.some((p) => p.exercice.startsWith('Straddle') || p.exercice.startsWith('OAH') || p.exercice.startsWith('Full'))

  const celebrer = (texte: string) => { setFete(texte); vibrer([20, 60, 20, 60, 80]); setTimeout(() => setFete(null), 3000) }

  // Palier débloqué depuis ta dernière visite ? -> confettis
  useEffect(() => {
    const atteints = etats.flatMap((x) => x.paliers.filter((p) => p.atteint).map((p) => p.palier.id))
    let vus: string[] | null = null
    try { vus = JSON.parse(localStorage.getItem(VUS) || 'null') } catch { /* rien */ }
    const nouveaux = vus ? atteints.filter((id) => !vus!.includes(id)) : []
    if (nouveaux.length) {
      const p = etats.flatMap((x) => x.paliers).find((x) => x.palier.id === nouveaux.at(-1))!
      celebrer(`Palier débloqué : ${p.palier.nom} !`)
    }
    try { localStorage.setItem(VUS, JSON.stringify(atteints)) } catch { /* rien */ }
  }, [etats])

  const enregistrerPlusieurs = async (liste: Progression[]) => { for (const p of liste) await enregistrer(p) }
  const enregistrerUn = async (p: Progression) => {
    const avant = d.progression.filter((x) => x.exercice === p.exercice)
    await enregistrer(p)
    if (avant.length && p.valeur > Math.max(...avant.map((x) => x.valeur))) celebrer(`Nouveau record : ${p.valeur} ${p.unite} en ${p.exercice} !`)
  }

  const listeQuetes = quetes(d)
  const listeBadges = badges(d)
  const groupes = Object.entries(d.progression.reduce<Record<string, Progression[]>>((acc, p) => ((acc[p.exercice] ??= []).push(p), acc), {}))
    .map(([ex, l]) => [ex, l.sort((a, b) => a.jour.localeCompare(b.jour))] as const)

  return (
    <div>
      <AnimatePresence>{fete && <><Confettis /><motion.div className="toast" style={{ zIndex: 71 }} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>🏆 {fete}</motion.div></>}</AnimatePresence>
      <h1 className="page-title">Progrès</h1>
      <div className="page-sub">Tes objectifs, tes records, ton niveau</div>

      <CarteNiveau d={d} />
      {sansDepart && <PointDeDepart enregistrer={enregistrerPlusieurs} />}

      {/* --- Les objectifs --- */}
      <div className="section-title">Mes objectifs</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        {etats.map((x, i) => (
          <motion.button key={x.objectif.id} whileTap={{ scale: 0.95 }} onClick={() => { vibrer(); setChoix(i) }}
            style={{ padding: '12px 6px 10px', borderRadius: 18, textAlign: 'center', background: choix === i ? `color-mix(in srgb, ${x.objectif.couleur} 14%, var(--card))` : 'var(--card)',
              border: `1.5px solid ${choix === i ? x.objectif.couleur : 'var(--line)'}` }}>
            <div style={{ fontSize: 24 }}>{x.objectif.emoji}</div>
            <div style={{ fontSize: 12, fontWeight: 700, margin: '4px 0 6px', lineHeight: 1.2 }}>{x.objectif.nom}</div>
            <BarreAnimee part={x.progression} couleur={x.objectif.couleur} hauteur={5} />
            <div className="small muted" style={{ marginTop: 4 }}>{Math.round(x.progression * 100)} %</div>
          </motion.button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={o.id} className="card" style={{ marginTop: 10, background: `linear-gradient(170deg, color-mix(in srgb, ${o.couleur} 10%, var(--card)), var(--card) 55%)` }}
          initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
          <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
            <Anneau valeur={Math.round(e.progression * 100)} couleur={o.couleur} taille={104} titre="OBJECTIF" />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 22, fontWeight: 800 }}>{o.emoji} {o.nom}</div>
              <div className="small muted">{e.atteints}/{e.paliers.length} paliers franchis</div>
              {e.eta ? (
                <div style={{ marginTop: 8 }}>
                  <div className="small">🎯 Estimé <strong>vers {moisAnnee(e.eta)}</strong></div>
                  <div className="small muted">dans {dansCombien(e.eta)} · {e.fiable ? 'd\'après ta progression' : 'estimation indicative'}</div>
                </div>
              ) : <div className="small" style={{ marginTop: 8, color: o.couleur, fontWeight: 700 }}>🏆 Objectif atteint !</div>}
            </div>
          </div>

          {prediction && (
            <div className="advice" style={{ marginTop: 14, padding: 12 }}>
              <span className="icon">⏱️</span>
              <span className="small">Temps marathon estimé aujourd'hui : <strong>{Math.floor(prediction.minutes / 60)}h{String(Math.round(prediction.minutes % 60)).padStart(2, '0')}</strong> (d'après tes {prediction.depuis}).</span>
            </div>
          )}

          {e.courant && <>
            <div className="section-title" style={{ marginTop: 18 }}>Palier en cours : {e.courant.palier.nom}</div>
            <GraphiqueObjectif e={e} />
          </>}
          {o.id === 'marathon' && <KmSemaines d={d} />}

          <div className="section-title" style={{ marginTop: 18 }}>Le chemin</div>
          <Chemin e={e} />
          <p className="small muted" style={{ marginBottom: 0, marginTop: 16 }}>💡 {o.conseil}</p>
          {o.id === 'marathon' && <p className="small muted" style={{ marginBottom: 0 }}>🧭 Pendant ton cycle Full Planche, garde tes sorties autour de 10-12 km : l'estimation repart dès que tu allonges.</p>}
        </motion.div>
      </AnimatePresence>

      {/* --- Quêtes --- */}
      <div className="section-title">Quêtes de la semaine</div>
      <div className="card">
        {listeQuetes.map((q, i) => {
          const ok = q.fait >= q.but
          return (
            <div key={q.nom} style={{ padding: '8px 0', borderTop: i ? '1px solid var(--line)' : 'none' }}>
              <div className="row small" style={{ marginBottom: 6 }}>
                <span style={{ fontWeight: 600 }}>{ok ? '✅' : q.emoji} {q.nom}</span>
                <span className={ok ? 'good' : 'muted'}>{Math.min(q.fait, q.but)}/{q.but} · +{q.xp} XP</span>
              </div>
              <BarreAnimee part={q.fait / q.but} couleur={ok ? '#16c784' : '#a371f7'} hauteur={6} delai={0.1 * i} />
            </div>
          )
        })}
      </div>

      {/* --- Badges --- */}
      <div className="section-title">Badges · {listeBadges.filter((b) => b.ok).length}/{listeBadges.length}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        {listeBadges.map((b, i) => (
          <motion.div key={b.id} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.03 * i }}
            style={{ padding: '12px 6px', borderRadius: 16, textAlign: 'center', background: b.ok ? 'linear-gradient(160deg, #2a2410, var(--card))' : 'var(--card)',
              border: `1px solid ${b.ok ? '#6b5a1a' : 'var(--line)'}` }}>
            <div style={{ fontSize: 28, filter: b.ok ? 'drop-shadow(0 0 8px #f5c51866)' : 'grayscale(1) opacity(.35)' }}>{b.emoji}</div>
            <div style={{ fontSize: 12, fontWeight: 700, marginTop: 4 }}>{b.nom}</div>
            <div style={{ fontSize: 10.5, color: 'var(--muted)', marginTop: 2, lineHeight: 1.3 }}>{b.ok ? b.desc : `🔒 ${b.avance ?? b.desc}`}</div>
          </motion.div>
        ))}
      </div>

      {/* --- Carnet --- */}
      <div className="row" style={{ marginTop: 26, marginBottom: 10 }}>
        <span className="section-title" style={{ margin: '0 4px' }}>Carnet</span>
        <button className="chip on" onClick={() => { vibrer(); setCarnetOuvert(true) }}>＋ Noter un résultat</button>
      </div>
      {groupes.length === 0 && <p className="small muted">Tes résultats apparaîtront ici (le mode séance les note aussi tout seul).</p>}
      {groupes.map(([ex, liste]) => {
        const rec = Math.max(...liste.map((p) => p.valeur))
        return (
          <div key={ex} className="card" style={{ padding: '12px 14px' }}>
            <div className="row">
              <div style={{ minWidth: 0 }}>
                <strong style={{ fontSize: 14 }}>{ex}</strong>
                <div className="small muted">{liste.length} mesure{liste.length > 1 ? 's' : ''} · dernière le {dateCourte(liste.at(-1)!.jour)}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {liste.length > 1 && (
                  <div style={{ width: 70, height: 32 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={liste}><YAxis hide domain={['dataMin', 'dataMax']} /><Area type="monotone" dataKey="valeur" stroke="#16c784" fill="#16c78422" strokeWidth={2} isAnimationActive={false} /></AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
                <span style={{ fontWeight: 800, fontSize: 18, color: 'var(--green)', whiteSpace: 'nowrap' }}>{rec} <span className="small muted">{liste[0].unite}</span></span>
              </div>
            </div>
          </div>
        )
      })}

      <Fiche ouverte={carnetOuvert} fermer={() => setCarnetOuvert(false)} titre="📒 Noter un résultat">
        <FormulaireCarnet d={d} enregistrer={enregistrerUn} fini={() => setCarnetOuvert(false)} />
      </Fiche>
    </div>
  )
}

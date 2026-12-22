import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Anneau } from '../components/Anneau'
import { Perfs } from '../components/Perfs'
import { aujourdhui, dateCourte, decaler, lundi, nb } from '../lib/dates'
import { quetes } from '../lib/gamification'
import { BarreAnimee } from '../components/Recompenses'
import { dansCombien, etatObjectif, moisAnnee, OBJECTIFS, predictionMarathon, type EtatObjectif } from '../lib/objectifs'
import type { Donnees, Progression } from '../lib/types'
import { vibrer } from '../lib/vibrer'
import { Glyphe, Monture } from '../components/Glyphe'
import { NIVEAU_REEL, NOTE_RECALAGE } from '../lib/recalage'
import { EXERCICES } from '../components/Perfs'

const VUS = 'garmin-coach-paliers-vus'
const t = (jour: string) => new Date(jour + 'T12:00').getTime()

function Confettis() {
  const couleurs = ['#3ddc97', '#e6c178', '#5aa9f0', '#9888f0', '#f0697a']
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
          <CartesianGrid vertical={false} stroke="#15181d" />
          <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} stroke="#5d636d" fontSize={11} tickLine={false} axisLine={false}
            tickFormatter={(x) => dateCourte(new Date(x).toISOString().slice(0, 10))} minTickGap={30} />
          <YAxis stroke="#5d636d" fontSize={11} tickLine={false} axisLine={false} width={34} domain={[0, (m: number) => Math.ceil(Math.max(m, c.palier.seuil) * 1.15)]} allowDecimals={false} />
          <Tooltip contentStyle={{ background: '#0d0f13', border: '1px solid #1b1e24', borderRadius: 12, fontSize: 13 }}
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
              <div style={{ position: 'absolute', inset: 0, borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 15, fontWeight: 600,
                background: p.atteint ? coul : courant ? 'var(--card-2)' : 'var(--card)', color: p.atteint ? '#03140d' : 'var(--muted)',
                border: `2px solid ${p.atteint || courant ? coul : 'var(--line)'}`, boxShadow: p.atteint ? `0 0 14px ${coul}66` : 'none' }}>
                {p.atteint ? '✓' : final ? <Glyphe nom="trophee" taille={14} /> : i + 1}
              </div>
            </div>
            <div style={{ flex: 1, minWidth: 0, paddingTop: 4, opacity: !p.atteint && !courant ? 0.5 : 1 }}>
              <div className="row">
                <strong style={{ fontSize: final ? 16 : 15 }}>{p.palier.nom}</strong>
                <span className="small muted">{p.atteint ? (p.le ? `le ${dateCourte(p.le)}` : 'acquis') : `${nb(p.actuel, p.palier.unite === 'km' ? 1 : 0)} / ${nb(p.palier.seuil, p.palier.unite === 'km' ? 1 : 0)} ${p.palier.unite}`}</span>
              </div>
              {courant && <div style={{ marginTop: 8 }}><BarreAnimee part={p.part} couleur={coul} delai={0.4} /></div>}
              {courant && e.etaCourant && <div className="small muted" style={{ marginTop: 6 }}>Estimé dans {dansCombien(e.etaCourant)}</div>}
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
          <XAxis dataKey="jour" tickFormatter={dateCourte} stroke="#5d636d" fontSize={10} tickLine={false} axisLine={false} minTickGap={20} />
          <YAxis stroke="#5d636d" fontSize={10} tickLine={false} axisLine={false} width={34} />
          <Tooltip contentStyle={{ background: '#0d0f13', border: '1px solid #1b1e24', borderRadius: 12, fontSize: 13 }} labelFormatter={(x) => `Semaine du ${dateCourte(String(x))}`} cursor={{ fill: '#ffffff08' }} />
          <Bar dataKey="km" fill="#5aa9f0" radius={[4, 4, 0, 0]} />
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
      <strong>Ton point de départ</strong>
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
      }}>{envoi ? 'Enregistrement…' : 'Lancer mes objectifs'}</button>
    </motion.div>
  )
}

/* ---------- Recaler mon niveau : repartir de ton vrai niveau, sans rien effacer ---------- */
function Recalage({ d, enregistrer, fermer }: { d: Donnees; enregistrer: (p: Progression[]) => Promise<void>; fermer: () => void }) {
  const [v, setV] = useState<Record<string, number>>(NIVEAU_REEL)
  const [envoi, setEnvoi] = useState(false)
  const actuel = (ex: string) => Math.max(0, ...d.progression.filter((p) => p.exercice === ex).map((p) => p.valeur))
  return (
    <motion.div className="card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} style={{ borderColor: '#5aa9f055', marginTop: 12 }}>
      <strong>Recaler mon niveau</strong>
      <p className="small muted" style={{ margin: '4px 0 12px' }}>
        Ton carnet repart de ton vrai niveau d'aujourd'hui : chaque progrès comptera comme un record dès qu'il arrive, au lieu de rattraper un départ trop haut.
        Rien n'est effacé (l'historique reste dans ta base). Pré-rempli avec ce que tu m'as dit.
      </p>
      {Object.keys(v).map((k) => {
        const u = EXERCICES[k] ?? 's', a = actuel(k)
        return (
          <div key={k} className="row" style={{ padding: '6px 0' }}>
            <span className="small">{k}{a > 0 && a !== v[k] && <span className="muted"> · avant {a} {u}</span>}</span>
            <div className="stepper">
              <button onClick={() => setV((x) => ({ ...x, [k]: Math.max(0, x[k] - 1) }))}>−</button>
              <span className="n" style={{ fontSize: 18 }}>{v[k]}<span className="small muted"> {u}</span></span>
              <button onClick={() => setV((x) => ({ ...x, [k]: x[k] + 1 }))}>+</button>
            </div>
          </div>
        )
      })}
      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        <button className="btn" style={{ flex: 2 }} disabled={envoi} onClick={async () => {
          setEnvoi(true)
          try {
            // Un 0 n'est noté que pour remettre à zéro un exercice déjà dans ton carnet
            await enregistrer(Object.entries(v).filter(([ex, x]) => x > 0 || actuel(ex) > 0)
              .map(([exercice, valeur]) => ({ jour: aujourdhui(), exercice, valeur, unite: EXERCICES[exercice] ?? 's', note: NOTE_RECALAGE })))
            fermer()
          } finally { setEnvoi(false) }
        }}>{envoi ? 'Enregistrement…' : 'Repartir de là'}</button>
        <button className="btn ghost" style={{ flex: 1 }} onClick={fermer}>Plus tard</button>
      </div>
    </motion.div>
  )
}

/* =========================================================================== */
export function Progres({ d, enregistrer }: { d: Donnees; enregistrer: (p: Progression) => Promise<void> }) {
  const etats = useMemo(() => OBJECTIFS.map((o) => etatObjectif(d, o)), [d])
  const [choix, setChoix] = useState(0)
  const [fete, setFete] = useState<string | null>(null)
  const e = etats[choix]
  const o = e.objectif
  const prediction = o.id === 'marathon' ? predictionMarathon(d) : null
  const sansDepart = !d.progression.some((p) => p.exercice.startsWith('Straddle') || p.exercice.startsWith('OAH') || p.exercice.startsWith('Full'))
  const dejaRecale = d.progression.some((p) => p.note === NOTE_RECALAGE)
  const [recalage, setRecalage] = useState<boolean | null>(null)   // null : ouverte tant que tu n'as jamais recalé
  const voirRecalage = !sansDepart && (recalage ?? !dejaRecale)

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
  const enregistrerSeanceCarnet = async (liste: Progression[]) => {
    const records = liste.filter((p) => {
      const avant = d.progression.filter((x) => x.exercice === p.exercice && x.jour !== p.jour)
      return avant.length && p.valeur > Math.max(...avant.map((x) => x.valeur))
    })
    for (const p of liste) await enregistrer(p)
    if (records.length === 1) celebrer(`Nouveau record : ${records[0].valeur} ${records[0].unite} en ${records[0].exercice} !`)
    else if (records.length > 1) celebrer(`${records.length} records battus en une séance !`)
  }

  const listeQuetes = quetes(d)

  return (
    <div>
      <AnimatePresence>{fete && <><Confettis /><motion.div className="toast" style={{ zIndex: 71, bottom: 'calc(env(safe-area-inset-bottom) + 146px)' }} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{fete}</motion.div></>}</AnimatePresence>
      {sansDepart && <PointDeDepart enregistrer={enregistrerPlusieurs} />}
      {voirRecalage && <Recalage d={d} enregistrer={enregistrerPlusieurs} fermer={() => setRecalage(false)} />}

      {/* --- Les objectifs --- */}
      <div className="section-title" style={{ marginTop: 4 }}>Mes objectifs</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        {etats.map((x, i) => (
          <motion.button key={x.objectif.id} whileTap={{ scale: 0.95 }} onClick={() => { vibrer(); setChoix(i) }}
            style={{ padding: '12px 6px 10px', borderRadius: 18, textAlign: 'center', background: choix === i ? `color-mix(in srgb, ${x.objectif.couleur} 14%, var(--card))` : 'var(--card)',
              border: `1px solid ${choix === i ? `color-mix(in srgb, ${x.objectif.couleur} 60%, transparent)` : 'var(--line)'}` }}>
            <Monture couleur={x.objectif.couleur} taille={46}>{x.objectif.emoji}</Monture>
            <div style={{ fontSize: 12.5, fontWeight: 500, margin: '6px 0 7px', lineHeight: 1.2 }}>{x.objectif.nom}</div>
            <BarreAnimee part={x.progression} couleur={x.objectif.couleur} hauteur={5} />
            <div className="small muted" style={{ marginTop: 4 }}>{Math.round(x.progression * 100)} %</div>
          </motion.button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={o.id} className="card" style={{ marginTop: 10, background: `linear-gradient(170deg, color-mix(in srgb, ${o.couleur} 10%, var(--card)), var(--card) 55%)` }}
          initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
          <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
            <Anneau valeur={Math.round(e.progression * 100)} couleur={o.couleur} taille={104} titre="Objectif" />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 22, fontWeight: 250 }}>{o.nom}</div>
              <div className="small muted">{e.atteints}/{e.paliers.length} paliers franchis</div>
              {e.eta ? (
                <div style={{ marginTop: 8 }}>
                  <div className="small">Estimé <strong>vers {moisAnnee(e.eta)}</strong></div>
                  <div className="small muted">dans {dansCombien(e.eta)} · {e.fiable ? 'd\'après ta progression' : 'estimation indicative'}</div>
                </div>
              ) : <div className="small" style={{ marginTop: 8, color: o.couleur, fontWeight: 600 }}>Objectif atteint !</div>}
            </div>
          </div>

          {prediction && (
            <div className="advice" style={{ marginTop: 14, padding: 12 }}>
              <Glyphe nom="sablier" couleur={o.couleur} taille={20} />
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
          <p className="small muted" style={{ marginBottom: 0, marginTop: 16 }}>{o.conseil}</p>
          {o.id === 'marathon' && <p className="small muted" style={{ marginBottom: 0 }}>Pendant ton cycle Full Planche, garde tes sorties autour de 10-12 km : l'estimation repart dès que tu allonges.</p>}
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
                <span style={{ fontWeight: 500 }}>{ok && <><Glyphe nom="coche" couleur="var(--green)" taille={15} trait={2.4} /> </>}{q.nom}</span>
                <span className={ok ? 'good' : 'muted'}>{Math.min(q.fait, q.but)}/{q.but} · +{q.xp} XP</span>
              </div>
              <BarreAnimee part={q.fait / q.but} couleur={ok ? '#3ddc97' : '#9888f0'} hauteur={6} delai={0.1 * i} />
            </div>
          )
        })}
      </div>

      {/* --- Mes perfs (calisthénie + course) --- */}
      <Perfs d={d} enregistrer={enregistrerSeanceCarnet} />
      {!voirRecalage && !sansDepart && (
        <button className="btn ghost" style={{ marginTop: 16 }} onClick={() => { vibrer(6); setRecalage(true); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>
          Recaler mon niveau{dejaRecale ? ' (à nouveau)' : ''}
        </button>
      )}
    </div>
  )
}

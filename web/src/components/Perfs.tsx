/**
 * « Mes perfs » : l'évolution de chaque exercice séance après séance, et tes courses.
 *  - Calisthénie : ton meilleur résultat de chaque séance (carnet + mode séance), record, tendance
 *  - Course : chaque sortie de la montre (distance, allure, FC moyenne)
 *  - « Noter ma séance » : après une séance, tu remplis tous tes exercices d'un coup
 */
import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from 'recharts'
import { Fiche } from './Fiche'
import { aujourdhui, dateCourte, decaler, nb } from '../lib/dates'
import type { Activite, Donnees, Progression } from '../lib/types'
import { dansCombien, moisAnnee } from '../lib/objectifs'
import { chrono, previsionCourse, previsionExercice, TYPES_COURSE } from '../lib/previsions'
import { vibrer } from '../lib/vibrer'

export const EXERCICES: Record<string, string> = {
  'Straddle planche': 's', 'Full planche': 's', 'Half-lay planche': 's', 'Tuck / adv. tuck planche': 's',
  'OAH straddle bras gauche': 's', 'OAH straddle bras droit': 's', 'OAH candlestick bras gauche': 's', 'OAH candlestick bras droit': 's',
  "HSPU d'affilée": 'reps',
}
const VERT = '#3ddc97', BLEU = '#5aa9f0', OR = '#e6c178', VIOLET = '#9888f0'
const t = (jour: string) => new Date(jour + 'T12:00').getTime()
const tip = { contentStyle: { background: '#0d0f13', border: '1px solid #1b1e24', borderRadius: 12, fontSize: 13 } }

/** Allure en minutes par km -> 5'32 */
export const allure = (minParKm: number | null) => {
  if (minParKm == null || !isFinite(minParKm)) return '–'
  const m = Math.floor(minParKm), s = Math.round((minParKm - m) * 60)
  return s === 60 ? `${m + 1}'00` : `${m}'${String(s).padStart(2, '0')}`
}
const allureDe = (a: Activite) => (a.duree_min && a.distance_km && a.distance_km > 0.3 ? a.duree_min / a.distance_km : null)

/** Pente (unité par semaine) d'une série de points, par moindres carrés */
function pente(points: { t: number; v: number }[]) {
  if (points.length < 3) return null
  const mx = points.reduce((a, p) => a + p.t, 0) / points.length, my = points.reduce((a, p) => a + p.v, 0) / points.length
  const sxx = points.reduce((a, p) => a + (p.t - mx) ** 2, 0)
  return sxx ? (points.reduce((a, p) => a + (p.t - mx) * (p.v - my), 0) / sxx) * 7 * 86400000 : null
}

function Stat({ label, valeur, sous, couleur }: { label: string; valeur: string; sous?: string; couleur?: string }) {
  return (
    <div style={{ background: 'var(--card-2)', borderRadius: 14, padding: '10px 8px', textAlign: 'center' }}>
      <div className="small muted" style={{ fontSize: 11 }}>{label}</div>
      <div style={{ fontWeight: 600, fontSize: 18, color: couleur }}>{valeur}</div>
      {sous && <div className="small muted" style={{ fontSize: 10.5 }}>{sous}</div>}
    </div>
  )
}

/* ---------- 🔮 Prévision d'un exercice ---------- */
function CartePrevision({ prev, unite }: { prev: NonNullable<ReturnType<typeof previsionExercice>>; unite: string }) {
  const v = (x: number) => `${nb(x, x % 1 && x < 20 ? 1 : 0)} ${unite}`
  const fiab = { bonne: '● tendance nette', moyenne: '◐ tendance moyenne', faible: '○ encore peu de données' }[prev.fiabilite]
  return (
    <div style={{ marginTop: 12, padding: 12, borderRadius: 14, background: 'linear-gradient(150deg, #9888f014, transparent 70%), var(--card)', border: '1px solid #9888f030' }}>
      <div className="row small" style={{ marginBottom: 6 }}>
        <strong>🔮 Prévision</strong><span className="muted" style={{ fontSize: 11 }}>{fiab}</span>
      </div>
      {prev.dateCap ? (
        <>
          <div style={{ fontSize: 15 }}>🎯 <strong>{v(prev.cap)}</strong> vers <strong style={{ color: VIOLET }}>{moisAnnee(prev.dateCap)}</strong>
            <span className="small muted"> (dans {dansCombien(prev.dateCap)})</span></div>
          {prev.dans4Semaines != null && prev.dans4Semaines > prev.record && (
            <div className="small" style={{ marginTop: 4 }}>📆 Dans 4 semaines : environ <strong>{v(prev.dans4Semaines)}</strong> <span className="muted">(+{v(prev.parSemaine)} par semaine)</span></div>
          )}
        </>
      ) : prev.plateau >= 4 || prev.parSemaine < 0 ? (
        <div className="small">⏸️ <strong>Plateau</strong>{prev.plateau ? ` : pas de record depuis ${prev.plateau} séances` : ''}. Change de stimulus : une variante plus facile en volume, des négatives, ou une semaine plus légère pour laisser les tendons rattraper.</div>
      ) : (
        <div className="small muted">Encore 2-3 séances sur au moins 10 jours, et je te dis quand tu atteindras {v(prev.cap)}.</div>
      )}
    </div>
  )
}

/* ---------- Calisthénie : un exercice ---------- */
function Exercice({ liste }: { liste: Progression[] }) {
  const unite = liste[0].unite
  const pts = liste.map((p, i) => {
    const avant = Math.max(0, ...liste.slice(0, i).map((x) => x.valeur))
    return { t: t(p.jour), jour: p.jour, valeur: p.valeur, record: p.valeur > avant ? p.valeur : undefined, note: p.note }
  })
  const record = Math.max(...liste.map((p) => p.valeur))
  const dernier = liste.at(-1)!, premier = liste[0]
  const p = pente(pts.slice(-10).map((x) => ({ t: x.t, v: x.valeur })))
  const prev = previsionExercice(liste)
  // Projection en pointillés : de ta dernière séance jusqu'au prochain cap
  const donnees: { t: number; valeur?: number; record?: number; projection?: number }[] = [...pts]
  if (prev?.dateCap) {
    donnees[donnees.length - 1] = { ...donnees.at(-1)!, projection: dernier.valeur }
    donnees.push({ t: t(prev.dateCap), projection: prev.cap })
  }
  const gain = dernier.valeur - premier.valeur
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, margin: '12px 0 4px' }}>
        <Stat label="Record" valeur={`${nb(record, record % 1 ? 1 : 0)} ${unite}`} couleur={OR} />
        <Stat label="Dernière" valeur={`${nb(dernier.valeur, dernier.valeur % 1 ? 1 : 0)} ${unite}`} sous={dateCourte(dernier.jour)} />
        <Stat label="Depuis le début" valeur={`${gain >= 0 ? '+' : ''}${nb(gain, gain % 1 ? 1 : 0)} ${unite}`} couleur={gain > 0 ? VERT : gain < 0 ? 'var(--red)' : undefined}
          sous={premier.valeur ? `${gain >= 0 ? '+' : ''}${Math.round((gain / premier.valeur) * 100)} %` : undefined} />
      </div>
      {liste.length > 1 ? (
        <div style={{ margin: '8px -8px 0 -14px' }}>
          <ResponsiveContainer width="100%" height={190}>
            <ComposedChart data={donnees} margin={{ top: 14, right: 14, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#15181d" />
              <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} stroke="#5d636d" fontSize={11} tickLine={false} axisLine={false}
                tickFormatter={(x) => dateCourte(new Date(x).toISOString().slice(0, 10))} minTickGap={30} />
              <YAxis stroke="#5d636d" fontSize={11} tickLine={false} axisLine={false} width={34} domain={[0, (m: number) => Math.ceil(m * 1.15)]} />
              <Tooltip {...tip} labelFormatter={(x) => dateCourte(new Date(Number(x)).toISOString().slice(0, 10))}
                formatter={(v, n) => [`${nb(Number(v), Number(v) % 1 ? 1 : 0)} ${unite}`, n === 'record' ? '🏆 record' : n === 'projection' ? '🔮 projection' : 'séance']} />
              <ReferenceLine y={record} stroke={OR} strokeDasharray="4 4" strokeOpacity={0.6} />
              <Line dataKey="valeur" stroke={VERT} strokeWidth={2.5} dot={{ r: 3 }} />
              <Scatter dataKey="record" fill={OR} shape="star" />
              <Line dataKey="projection" stroke={VIOLET} strokeDasharray="6 5" strokeWidth={2} dot={false} connectNulls />
              {prev?.dateCap && <ReferenceLine y={prev.cap} stroke={VIOLET} strokeDasharray="2 4" strokeOpacity={0.5}
                label={{ value: `🎯 ${prev.cap} ${unite}`, position: 'insideTopLeft', fill: VIOLET, fontSize: 11 }} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      ) : <p className="small muted">Note une 2e séance pour voir ta courbe.</p>}
      {prev && <CartePrevision prev={prev} unite={unite} />}
      {p != null && Math.abs(p) >= 0.05 && (
        <p className="small" style={{ margin: '6px 0 0' }}>{p > 0 ? '📈' : '📉'} Tendance des 10 dernières séances : <strong>{p > 0 ? '+' : ''}{nb(p, 1)} {unite} par semaine</strong></p>
      )}
      <div className="small muted" style={{ marginTop: 12, marginBottom: 4 }}>Historique</div>
      {[...pts].reverse().slice(0, 8).map((x) => (
        <div key={x.jour} className="row small" style={{ padding: '6px 0', borderTop: '1px solid var(--line)' }}>
          <span>{dateCourte(x.jour)}{x.note ? <span className="muted"> · {x.note}</span> : null}</span>
          <strong style={{ color: x.record ? OR : undefined }}>{x.record ? '🏆 ' : ''}{nb(x.valeur, x.valeur % 1 ? 1 : 0)} {unite}</strong>
        </div>
      ))}
    </>
  )
}

/* ---------- Course ---------- */
type MesureCourse = 'distance' | 'allure' | 'fc'
function Course({ d }: { d: Donnees }) {
  const [mesure, setMesure] = useState<MesureCourse>('distance')
  const courses = d.activites.filter((a) => TYPES_COURSE.includes(a.type) && (a.distance_km ?? 0) > 0.3).sort((a, b) => a.debut.localeCompare(b.debut))
  if (!courses.length) return <p className="small muted">Tes courses enregistrées par la montre apparaîtront ici automatiquement.</p>
  const km = courses.reduce((s, a) => s + (a.distance_km ?? 0), 0)
  const longue = Math.max(...courses.map((a) => a.distance_km ?? 0))
  const allures = courses.filter((a) => (a.distance_km ?? 0) >= 5).map(allureDe).filter((x): x is number => x != null)
  const meilleure = allures.length ? Math.min(...allures) : null
  const mois = courses.filter((a) => a.jour >= decaler(aujourdhui(), -30)).reduce((s, a) => s + (a.distance_km ?? 0), 0)
  // Heure réelle de départ (deux sorties le même jour ne tombent pas au même endroit)
  const pts = courses.map((a) => ({ t: new Date(a.debut.replace(' ', 'T')).getTime() || t(a.jour), distance: a.distance_km, allure: allureDe(a), fc: a.fc_moy }))
  const conf = {
    distance: { cle: 'distance', nom: 'Distance', fmt: (v: number) => `${nb(v, 1)} km`, inverse: false },
    allure: { cle: 'allure', nom: 'Allure', fmt: (v: number) => `${allure(v)} /km`, inverse: true },
    fc: { cle: 'fc', nom: 'FC moyenne', fmt: (v: number) => `${Math.round(v)} bpm`, inverse: false },
  }[mesure]
  const prevCourse = previsionCourse(d)
  const p = pente(pts.slice(-10).filter((x) => x[mesure] != null).map((x) => ({ t: x.t, v: x[mesure] as number })))
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, margin: '12px 0 10px' }}>
        <Stat label="Sorties" valeur={String(courses.length)} />
        <Stat label="Total" valeur={`${Math.round(km)} km`} sous={`${Math.round(mois)} km / 30 j`} />
        <Stat label="Plus longue" valeur={`${nb(longue, 1)}`} sous="km" couleur={OR} />
        <Stat label="Meilleure allure" valeur={allure(meilleure)} sous="sur 5 km +" couleur={VERT} />
      </div>
      <div className="seg" style={{ display: 'flex' }}>
        {(['distance', 'allure', 'fc'] as const).map((m) => (
          <button key={m} className={mesure === m ? 'on' : ''} style={{ flex: 1, padding: '7px 4px', fontSize: 13 }} onClick={() => { vibrer(6); setMesure(m) }}>
            {{ distance: '📏 Distance', allure: '⏱️ Allure', fc: '❤️ FC' }[m]}
          </button>
        ))}
      </div>
      <div style={{ margin: '8px -8px 0 -14px' }}>
        <ResponsiveContainer width="100%" height={190}>
          <ComposedChart data={pts} margin={{ top: 14, right: 14, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#15181d" />
            <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} stroke="#5d636d" fontSize={11} tickLine={false} axisLine={false}
              tickFormatter={(x) => dateCourte(new Date(x).toISOString().slice(0, 10))} minTickGap={30} />
            <YAxis stroke="#5d636d" fontSize={11} tickLine={false} axisLine={false} width={38} reversed={conf.inverse}
              domain={mesure === 'distance' ? [0, 'auto'] : ['auto', 'auto']} tickFormatter={(v) => (mesure === 'allure' ? allure(v) : String(Math.round(v)))} />
            <Tooltip {...tip} labelFormatter={(x) => dateCourte(new Date(Number(x)).toISOString().slice(0, 10))} formatter={(v) => [conf.fmt(Number(v)), conf.nom]} />
            {mesure === 'distance'
              ? <Bar dataKey="distance" fill={BLEU} radius={[4, 4, 0, 0]} barSize={12} />
              : <Line dataKey={conf.cle} stroke={mesure === 'fc' ? 'var(--red)' : VERT} strokeWidth={2.5} dot={{ r: 3 }} connectNulls />}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {mesure === 'allure' && <p className="small muted" style={{ margin: '4px 0 0' }}>Plus haut = plus rapide.</p>}
      {prevCourse && (
        <div style={{ marginTop: 12, padding: 12, borderRadius: 14, background: 'linear-gradient(150deg, #5aa9f014, transparent 70%), var(--card)', border: '1px solid #5aa9f030' }}>
          <div className="row small" style={{ marginBottom: 8 }}>
            <strong>🔮 Tes chronos estimés aujourd'hui</strong>
            <span className="muted" style={{ fontSize: 11 }}>d'après {nb(prevCourse.depuis.distance_km, 1)} km le {dateCourte(prevCourse.depuis.jour)}</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, textAlign: 'center' }}>
            {prevCourse.distances.map((x) => {
              const gain = x.ilYAUnMois != null ? x.ilYAUnMois - x.minutes : 0
              return (
                <div key={x.nom}>
                  <div className="small muted" style={{ fontSize: 11 }}>{x.nom}</div>
                  <div style={{ fontWeight: 600, fontSize: 15 }}>{chrono(x.minutes)}</div>
                  {Math.abs(gain) >= 0.1 && <div style={{ fontSize: 10.5, color: gain > 0 ? VERT : 'var(--red)' }}>{gain > 0 ? '−' : '+'}{chrono(Math.abs(gain))} / 1 mois</div>}
                </div>
              )
            })}
          </div>
          <p className="small muted" style={{ margin: '8px 0 0', fontSize: 11 }}>Formule de Riegel : fiable jusqu'à ~4× la distance de référence. Au-delà (marathon depuis un 5 km), c'est optimiste sans sorties longues.</p>
        </div>
      )}
      {p != null && mesure !== 'fc' && Math.abs(p) > (mesure === 'allure' ? 0.02 : 0.2) && (
        <p className="small" style={{ margin: '6px 0 0' }}>
          {(mesure === 'allure' ? p < 0 : p > 0) ? '📈' : '📉'} Tendance des 10 dernières sorties :{' '}
          <strong>{mesure === 'allure' ? `${p < 0 ? '−' : '+'}${Math.round(Math.abs(p) * 60)} s/km par semaine` : `${p > 0 ? '+' : ''}${nb(p, 1)} km par semaine`}</strong>
        </p>
      )}
      <div className="small muted" style={{ marginTop: 12, marginBottom: 4 }}>Dernières sorties</div>
      {[...courses].reverse().slice(0, 8).map((a) => (
        <div key={a.id} className="row small" style={{ padding: '6px 0', borderTop: '1px solid var(--line)' }}>
          <span>{dateCourte(a.jour)} <span className="muted">· {a.nom ?? 'Course'}</span></span>
          <span><strong>{nb(a.distance_km, 1)} km</strong> <span className="muted">· {allure(allureDe(a))} · {a.fc_moy ?? '–'} bpm</span></span>
        </div>
      ))}
    </>
  )
}

/* ---------- Noter toute une séance d'un coup ---------- */
function NoterSeance({ d, enregistrer, fini }: { d: Donnees; enregistrer: (l: Progression[]) => Promise<void>; fini: () => void }) {
  const exercices = useMemo(() => {
    const e = { ...EXERCICES }
    d.progression.forEach((p) => { e[p.exercice] ??= p.unite })
    return e
  }, [d.progression])
  const [valeurs, setValeurs] = useState<Record<string, string>>({})
  const [autres, setAutres] = useState<{ nom: string; unite: string; valeur: string }[]>([])
  const [jour, setJour] = useState(aujourdhui())
  const [note, setNote] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const meilleur = (ex: string) => Math.max(0, ...d.progression.filter((p) => p.exercice === ex).map((p) => p.valeur))
  const lignes = [
    ...Object.entries(valeurs).map(([exercice, v]) => ({ exercice, unite: exercices[exercice], v })),
    ...autres.filter((a) => a.nom.trim()).map((a) => ({ exercice: a.nom.trim(), unite: a.unite, v: a.valeur })),
  ].map((l) => ({ ...l, valeur: parseFloat(l.v.replace(',', '.')) })).filter((l) => l.valeur > 0)

  return (
    <div>
      <p className="small muted" style={{ marginTop: 0 }}>Ton meilleur résultat de la séance pour chaque exercice travaillé. Laisse vide ce que tu n'as pas fait.</p>
      <div className="row" style={{ gap: 8 }}>
        <span className="small">Séance du</span>
        <input className="field" type="date" value={jour} max={aujourdhui()} onChange={(e) => setJour(e.target.value)} style={{ maxWidth: 170 }} />
      </div>
      {Object.entries(exercices).map(([ex, u]) => {
        const rec = meilleur(ex), v = parseFloat((valeurs[ex] ?? '').replace(',', '.'))
        return (
          <div key={ex} className="row" style={{ padding: '7px 0', borderTop: '1px solid var(--line)', gap: 10 }}>
            <span style={{ minWidth: 0 }}>
              <span className="small" style={{ display: 'block', fontWeight: 600 }}>{ex}</span>
              <span className="small muted" style={{ fontSize: 11 }}>{rec ? `record ${nb(rec, rec % 1 ? 1 : 0)} ${u}` : 'pas encore de record'}{v > rec && rec ? ' · 🏆 nouveau record !' : ''}</span>
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>
              <input className="field" inputMode="decimal" placeholder="–" value={valeurs[ex] ?? ''} style={{ width: 70, textAlign: 'center', borderColor: v > rec && rec ? OR : undefined }}
                onChange={(e) => setValeurs((x) => ({ ...x, [ex]: e.target.value }))} />
              <span className="small muted" style={{ width: 30 }}>{u}</span>
            </span>
          </div>
        )
      })}
      {autres.map((a, i) => (
        <div key={i} className="row" style={{ padding: '7px 0', borderTop: '1px solid var(--line)', gap: 6 }}>
          <input className="field" placeholder="Exercice" value={a.nom} onChange={(e) => setAutres((l) => l.map((x, k) => (k === i ? { ...x, nom: e.target.value } : x)))} />
          <input className="field" inputMode="decimal" placeholder="–" value={a.valeur} style={{ width: 64, textAlign: 'center' }}
            onChange={(e) => setAutres((l) => l.map((x, k) => (k === i ? { ...x, valeur: e.target.value } : x)))} />
          <div className="seg">{['s', 'reps', 'kg'].map((u) => <button key={u} className={a.unite === u ? 'on' : ''} onClick={() => setAutres((l) => l.map((x, k) => (k === i ? { ...x, unite: u } : x)))}>{u}</button>)}</div>
        </div>
      ))}
      <button className="chip" style={{ marginTop: 10 }} onClick={() => setAutres((l) => [...l, { nom: '', unite: 'reps', valeur: '' }])}>➕ Autre exercice</button>
      <input className="field" style={{ marginTop: 12 }} placeholder="Note (élastique, bonne forme, poignet sensible…)" value={note} onChange={(e) => setNote(e.target.value)} />
      <motion.button className="btn" style={{ marginTop: 12 }} whileTap={{ scale: 0.97 }} disabled={envoi || !lignes.length}
        onClick={async () => {
          setEnvoi(true)
          try {
            await enregistrer(lignes.map((l) => {
              const memeJour = d.progression.find((p) => p.exercice === l.exercice && p.jour === jour)
              return { jour, exercice: l.exercice, valeur: Math.max(l.valeur, memeJour?.valeur ?? 0), unite: l.unite, note: note || null }
            }))
            setValeurs({}); setAutres([]); setNote(''); fini()
          } finally { setEnvoi(false) }
        }}>
        {envoi ? 'Enregistrement…' : lignes.length ? `Enregistrer ${lignes.length} exercice${lignes.length > 1 ? 's' : ''}` : 'Remplis au moins un exercice'}
      </motion.button>
    </div>
  )
}

/* =========================================================================== */
export function Perfs({ d, enregistrer }: { d: Donnees; enregistrer: (l: Progression[]) => Promise<void> }) {
  const [vue, setVue] = useState<'cali' | 'course'>('cali')
  const [noter, setNoter] = useState(false)
  const groupes = useMemo(() => {
    const g: Record<string, Progression[]> = {}
    for (const p of d.progression) (g[p.exercice] ??= []).push(p)
    return Object.entries(g).map(([ex, l]) => [ex, l.sort((a, b) => a.jour.localeCompare(b.jour))] as const)
      .sort((a, b) => b[1].at(-1)!.jour.localeCompare(a[1].at(-1)!.jour))   // les plus récents d'abord
  }, [d.progression])
  const [exo, setExo] = useState<string | null>(null)
  const choisi = groupes.find(([ex]) => ex === exo) ?? groupes[0]

  return (
    <>
      <div className="row" style={{ marginTop: 26, marginBottom: 10 }}>
        <span className="section-title" style={{ margin: '0 4px' }}>Mes perfs</span>
        <button className="chip on" onClick={() => { vibrer(); setNoter(true) }}>＋ Noter ma séance</button>
      </div>
      <div className="card">
        <div className="seg" style={{ display: 'flex' }}>
          {([['cali', '🤸 Calisthénie'], ['course', '🏃 Course']] as const).map(([v, nom]) => (
            <button key={v} className={vue === v ? 'on' : ''} style={{ flex: 1, padding: '8px 6px' }} onClick={() => { vibrer(6); setVue(v) }}>{nom}</button>
          ))}
        </div>
        <AnimatePresence mode="wait">
          <motion.div key={vue} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
            {vue === 'course' ? <Course d={d} /> : !choisi ? (
              <p className="small muted">Après ta séance, touche « Noter ma séance » : chaque exercice aura sa courbe ici (le mode séance les note aussi tout seul).</p>
            ) : (
              <>
                <div className="chips" style={{ marginTop: 12 }}>
                  {groupes.map(([ex]) => <button key={ex} className={`chip ${choisi[0] === ex ? 'on' : ''}`} onClick={() => { vibrer(6); setExo(ex) }}>{ex}</button>)}
                </div>
                <Exercice key={choisi[0]} liste={[...choisi[1]]} />
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      <Fiche ouverte={noter} fermer={() => setNoter(false)} titre="📒 Noter ma séance">
        <NoterSeance d={d} enregistrer={enregistrer} fini={() => setNoter(false)} />
      </Fiche>
    </>
  )
}

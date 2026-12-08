/**
 * Le Wrapped de la semaine, façon « stories » : plein écran, défilement automatique,
 * touche à droite pour avancer, à gauche pour revenir.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { dateCourte, duree, nb } from '../lib/dates'
import { lireDeblocages } from '../lib/deblocages'
import { badges, COLLECTIONS, trophees, NIVEAUX_TROPHEE } from '../lib/gamification'
import { moisAnnee } from '../lib/objectifs'
import type { Donnees } from '../lib/types'
import { vibrer } from '../lib/vibrer'
import { wrapped as calculer } from '../lib/wrapped'
import { succes } from '../lib/succes'

const DUREE = 6500   // ms par écran

/** Badges, paliers de trophées, collections et succès cachés débloqués entre deux dates (dates gardées sur le téléphone et en ligne) */
export function debloquesEntre(d: Donnees, debut: string, fin: string) {
  const dates = lireDeblocages(d.deblocages) ?? {}
  const noms = new Map<string, string>()
  badges(d).forEach((b) => noms.set(`b:${b.id}`, `${b.emoji} ${b.nom}`))
  trophees(d).forEach((tr) => NIVEAUX_TROPHEE.forEach((nv) => noms.set(`t:${tr.id}:${nv.cle}`, `${tr.emoji} ${tr.nom} ${nv.nom}`)))
  COLLECTIONS.forEach((c) => noms.set(`c:${c.id}`, `${c.emoji} Collection ${c.nom} (titre « ${c.titre} »)`))
  succes(d).forEach((s) => noms.set(`s:${s.id}`, `${s.emoji} ${s.nom} (succès caché)`))
  return Object.entries(dates).filter(([, j]) => j && j >= debut && j <= fin).map(([id]) => noms.get(id)).filter((x): x is string => !!x)
}

export function Ecart({ val, avant, unite = '', inverse = false, fmt = (x: number) => nb(x), vs = "semaine d'avant" }: { val: number | null; avant: number | null; unite?: string; inverse?: boolean; fmt?: (x: number) => string; vs?: string }) {
  if (val == null || avant == null) return null
  const e = val - avant
  if (Math.abs(e) < 0.5) return <div className="small" style={{ opacity: 0.8 }}>= comme {vs === "semaine d'avant" ? "la semaine d'avant" : `le ${vs}`}</div>
  const bien = inverse ? e < 0 : e > 0
  return <div style={{ fontWeight: 500, color: bien ? '#3ddc97' : '#f0697a' }}>{e > 0 ? '▲ +' : '▼ −'}{fmt(Math.abs(e))}{unite} vs {vs}</div>
}

export const Gros = ({ children, delai = 0.15 }: { children: ReactNode; delai?: number }) => (
  <motion.div initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: delai, type: 'spring', stiffness: 180, damping: 13 }}
    style={{ fontSize: 80, fontWeight: 200, lineHeight: 1, letterSpacing: '-0.03em', margin: '8px 0 10px' }}>{children}</motion.div>
)
export const Ligne = ({ children, i }: { children: ReactNode; i: number }) => (
  <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 + i * 0.25 }}
    style={{ fontSize: 17, margin: '10px 0', lineHeight: 1.35 }}>{children}</motion.div>
)
export const Surtitre = ({ children }: { children: ReactNode }) => (
  <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 0.85, y: 0 }} style={{ fontSize: 11, letterSpacing: '.22em', fontWeight: 500, textTransform: 'uppercase' }}>{children}</motion.div>
)

export function Wrapped({ d, lundi, fermer }: { d: Donnees; lundi: string; fermer: () => void }) {
  const w = useMemo(() => calculer(d, lundi), [d, lundi])
  // Badges et paliers débloqués pendant la semaine (dates gardées sur le téléphone)
  const debloques = useMemo(() => debloquesEntre(d, w.lundi, w.dimanche), [d, w])

  const ecrans: Ecran[] = [
    { fond: '#6a4cc4', contenu: <>
      <Surtitre>Ton Wrapped</Surtitre>
      <Gros>🎬</Gros>
      <div style={{ fontSize: 30, fontWeight: 300, lineHeight: 1.1 }}>La semaine du {dateCourte(w.lundi)} au {dateCourte(w.dimanche)}</div>
      <Ligne i={0}>{w.enCours ? 'Elle n\'est pas finie, mais voilà déjà le bilan.' : 'Installe-toi. On fait le bilan.'}</Ligne>
    </> },
    { fond: '#3ddc97', contenu: <>
      <Surtitre>💚 Récupération</Surtitre>
      <Gros>{w.recup.moy != null ? `${Math.round(w.recup.moy)} %` : '–'}</Gros>
      <Ecart val={w.recup.moy} avant={w.recup.avant} unite=" pts" />
      <Ligne i={0}>{w.recup.verts} jour{w.recup.verts > 1 ? 's' : ''} dans le vert sur {w.recup.jours}</Ligne>
      {w.recup.meilleur && <Ligne i={1}>Ton meilleur réveil : <strong>{w.recup.meilleur.score} %</strong> le {dateCourte(w.recup.meilleur.jour)}</Ligne>}
    </> },
    { fond: '#9888f0', contenu: <>
      <Surtitre>🌙 Sommeil</Surtitre>
      <Gros>{duree(w.sommeil.moy)}</Gros>
      <Ecart val={w.sommeil.moy} avant={w.sommeil.avant} fmt={(x) => `${Math.round(x)} min`} />
      <Ligne i={0}>par nuit en moyenne (ton besoin : {duree(w.sommeil.besoin)})</Ligne>
      {w.sommeil.plusLongue && <Ligne i={1}>Ta plus grosse nuit : <strong>{duree(w.sommeil.plusLongue.min)}</strong> le {dateCourte(w.sommeil.plusLongue.jour)}</Ligne>}
      {w.sommeil.coucher && <Ligne i={2}>Au lit vers <strong>{w.sommeil.coucher}</strong> en moyenne{w.sommeil.dette > 60 ? ` · dette de ${duree(w.sommeil.dette)}` : ''}</Ligne>}
    </> },
    { fond: '#5aa9f0', contenu: <>
      <Surtitre>🔥 Entraînement</Surtitre>
      <Gros>{w.sport.seances + w.sport.courses}</Gros>
      <Ligne i={-1}>séance{w.sport.seances + w.sport.courses > 1 ? 's' : ''} cette semaine</Ligne>
      <Ligne i={0}>🤸 {w.sport.seances} de calisthénie <span style={{ opacity: 0.7 }}>(semaine d'avant : {w.sport.seancesAvant})</span></Ligne>
      {w.sport.courses > 0 && <Ligne i={1}>🏃 {w.sport.courses} course{w.sport.courses > 1 ? 's' : ''}, <strong>{nb(w.sport.km, 1)} km</strong> <span style={{ opacity: 0.7 }}>(avant : {nb(w.sport.kmAvant, 1)})</span></Ligne>}
      <Ligne i={2}>Charge totale : <strong>{Math.round(w.sport.effort)} pts</strong>{w.sport.effortAvant ? ` (${w.sport.effort >= w.sport.effortAvant ? '+' : '−'}${Math.round(Math.abs(w.sport.effort / w.sport.effortAvant - 1) * 100)} %)` : ''}</Ligne>
    </> },
    { fond: '#e6c178', contenu: <>
      <Surtitre>🏆 Tes perfs</Surtitre>
      {w.records.length ? <>
        <Gros>{w.records.length}</Gros>
        <Ligne i={-1}>record{w.records.length > 1 ? 's' : ''} battu{w.records.length > 1 ? 's' : ''}</Ligne>
        {w.records.slice(0, 3).map((r, i) => <Ligne key={r.exercice} i={i}>{r.exercice} : <strong>{nb(r.valeur, r.valeur % 1 ? 1 : 0)} {r.unite}</strong> <span style={{ opacity: 0.75 }}>(avant {nb(r.avant, r.avant % 1 ? 1 : 0)})</span></Ligne>)}
      </> : <>
        <Gros>0</Gros>
        <Ligne i={0}>record cette semaine. Ça arrive : les records se préparent pendant les semaines calmes.</Ligne>
      </>}
      {w.prevision && <Ligne i={3}>🔮 À ce rythme : <strong>{w.prevision.exercice} {w.prevision.cap} {w.prevision.unite}</strong> vers {moisAnnee(w.prevision.date)}</Ligne>}
    </> },
    ...(w.missions.score == null ? [] : [{ fond: '#9888f0', contenu: <>
      <Surtitre>🎯 Missions</Surtitre>
      <Gros>{Math.round(w.missions.score! * 100)} %</Gros>
      <Ligne i={-1}>de tes missions du jour accomplies</Ligne>
      <Ligne i={0}>✨ {w.missions.parfaites} journée{w.missions.parfaites > 1 ? 's' : ''} parfaite{w.missions.parfaites > 1 ? 's' : ''}</Ligne>
      <Ligne i={1}>📆 {w.missions.hebdosOk}/{w.missions.hebdos} missions de la semaine</Ligne>
      <Ligne i={2}><strong>{w.missions.xp >= 0 ? '+' : ''}{w.missions.xp} XP</strong> gagnés</Ligne>
    </> }]),
    ...(debloques.length ? [{ fond: '#e07ab8', contenu: <>
      <Surtitre>🎖️ Débloqué cette semaine</Surtitre>
      <Gros>{debloques.length}</Gros>
      {debloques.slice(0, 5).map((n, i) => <Ligne key={n} i={i}>{n}</Ligne>)}
      {debloques.length > 5 && <Ligne i={5}>… et {debloques.length - 5} autre{debloques.length > 6 ? 's' : ''}</Ligne>}
    </> }] : []),
    { fond: '#e6c178', contenu: <>
      <Surtitre>Ton titre de la semaine</Surtitre>
      <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: 0.2, type: 'spring', stiffness: 160, damping: 10 }}
        style={{ position: 'relative', width: 120, height: 120, margin: '26px 0 22px', display: 'grid', placeItems: 'center', fontSize: 56 }}>
        <div className="couronne" style={{ inset: -24, filter: 'blur(18px)' }} />
        <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: '#030405' }} />
        <span style={{ position: 'relative' }}>{w.titre.emoji}</span></motion.div>
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} style={{ fontSize: 36, fontWeight: 200, lineHeight: 1.1 }}>{w.titre.nom}</motion.div>
      <Ligne i={1}>{w.titre.phrase}</Ligne>
    </> },
  ]

  return <Histoires ecrans={ecrans} fermer={fermer} />
}

export interface Ecran { fond: string; contenu: ReactNode }
/** Le lecteur façon « stories » : défilement automatique, barres de progression, boutons à la fin */
export function Histoires({ ecrans, fermer, fin = "C'est parti 💪" }: { ecrans: Ecran[]; fermer: () => void; fin?: string }) {
  const [i, setI] = useState(0)
  const dernier = i === ecrans.length - 1
  useEffect(() => {
    if (dernier) return
    const t = setTimeout(() => setI((x) => Math.min(x + 1, ecrans.length - 1)), DUREE)
    return () => clearTimeout(t)
  }, [i, dernier, ecrans.length])
  // Pas de vibration au premier écran : le Wrapped peut s'ouvrir tout seul, avant que tu aies touché l'écran
  useEffect(() => { if (i > 0) vibrer(i === ecrans.length - 1 ? [20, 50, 20, 50, 60] : 8) }, [i, ecrans.length])

  const toucher = (x: number) => {
    if (x < window.innerWidth / 3) setI((v) => Math.max(0, v - 1))
    else if (!dernier) setI((v) => v + 1)
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      style={{ position: 'fixed', inset: 0, zIndex: 90, color: '#fff', overflow: 'hidden', userSelect: 'none' }}>
      <AnimatePresence mode="popLayout">
        <motion.div key={i} initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}
          onClick={(e) => toucher(e.clientX)}
          style={{ position: 'absolute', inset: 0, background: `radial-gradient(120% 70% at 20% 0%, color-mix(in srgb, ${ecrans[i].fond} 30%, transparent), transparent 60%), radial-gradient(90% 60% at 100% 100%, color-mix(in srgb, ${ecrans[i].fond} 18%, transparent), transparent 70%), #030405`, padding: 'calc(env(safe-area-inset-top) + 70px) 28px 40px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div style={{ maxWidth: 460, margin: '0 auto', width: '100%' }}>{ecrans[i].contenu}</div>
        </motion.div>
      </AnimatePresence>

      {/* Barres de progression */}
      <div style={{ position: 'absolute', top: 'calc(env(safe-area-inset-top) + 12px)', left: 12, right: 12, display: 'flex', gap: 4, pointerEvents: 'none' }}>
        {ecrans.map((_, k) => (
          <div key={k} style={{ flex: 1, height: 3, borderRadius: 3, background: 'rgba(255,255,255,.3)', overflow: 'hidden' }}>
            <motion.div key={`${k}-${i}`} initial={{ width: k < i || (k === i && dernier) ? '100%' : '0%' }}
              animate={{ width: k <= i ? '100%' : '0%' }}
              transition={{ duration: k === i && !dernier ? DUREE / 1000 : 0, ease: 'linear' }} style={{ height: '100%', background: '#fff' }} />
          </div>
        ))}
      </div>
      <button aria-label="Fermer" onClick={fermer}
        style={{ position: 'absolute', top: 'calc(env(safe-area-inset-top) + 24px)', right: 14, width: 38, height: 38, borderRadius: 99, background: 'rgba(0,0,0,.25)', color: '#fff', fontSize: 20 }}>✕</button>
      {dernier && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1 }}
          style={{ position: 'absolute', left: 24, right: 24, bottom: 'calc(env(safe-area-inset-bottom) + 28px)', display: 'flex', gap: 10, maxWidth: 460, margin: '0 auto' }}>
          <button className="btn ghost" style={{ flex: 1 }} onClick={() => setI(0)}>↺ Revoir</button>
          <button className="btn" style={{ flex: 1 }} onClick={fermer}>{fin}</button>
        </motion.div>
      )}
    </motion.div>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Anneau } from '../components/Anneau'
import { MissionsDuJour } from '../components/Habitudes'
import { AnneauxMissions, Calendrier, GraphiquesXp } from '../components/GraphiquesVie'
import { BarreAnimee } from '../components/Recompenses'
import { EpinglerEtape, MaTodo, MesObjectifs, type ActionsVie } from '../components/Todo'
import { ouvrirArsenal } from '../components/Arsenal'
import { aujourdhui, dateCourte, decaler, lundi } from '../lib/dates'
import type { Donnees, ObjectifVie, SuiviVie } from '../lib/types'
import {
  CATEGORIES, clePeriodeMois, clePeriodeSaison, compteHebdo, defiDuMois, etapesFaites, finMois, finSaison, idEtape, idHebdo,
  missionsDeLaSemaine, missionsDuJour, queteDeSaison, scoreJour, statsVie, suivi, XP_VIE, type Projet,
} from '../lib/vie'
import { vibrer } from '../lib/vibrer'

const LETTRES = ['D', 'L', 'M', 'M', 'J', 'V', 'S']
const jusqua = (fin: string) => Math.max(0, Math.round((new Date(fin + 'T23:59').getTime() - Date.now()) / 86400000))

function Confettis() {
  const couleurs = ['#3ddc97', '#e6c178', '#5aa9f0', '#9888f0', '#f0697a']
  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 70, overflow: 'hidden' }}>
      {Array.from({ length: 70 }, (_, i) => (
        <motion.div key={i} initial={{ x: '50vw', y: '40vh', scale: 0 }}
          animate={{ x: `${Math.random() * 100}vw`, y: `${Math.random() * 100 + 20}vh`, scale: 1, rotate: Math.random() * 720 }}
          transition={{ duration: 1.4 + Math.random(), ease: 'easeOut' }}
          style={{ position: 'absolute', width: 8, height: 12, borderRadius: 2, background: couleurs[i % couleurs.length] }} />
      ))}
    </div>
  )
}

function Minuit() {
  const [m, setM] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setM(Date.now()), 30000); return () => clearInterval(t) }, [])
  const fin = new Date(); fin.setHours(24, 0, 0, 0)
  const reste = Math.max(0, fin.getTime() - m)
  return <>{Math.floor(reste / 3600000)} h {String(Math.floor((reste % 3600000) / 60000)).padStart(2, '0')}</>
}

/* ---------- Défi du mois / quête de la saison ---------- */
function CarteProjet({ d, p, cle, fin, titre, xpEtape, xpFin, sauver, celebrer, actions }: {
  d: Donnees; p: Projet; cle: string; fin: string; titre: string; xpEtape: number; xpFin: number
  sauver: (s: SuiviVie) => Promise<void>; celebrer: (t: string) => void; actions: ActionsVie
}) {
  const faites = etapesFaites(d, cle, p.etapes.length)
  const n = faites.filter(Boolean).length
  const coul = CATEGORIES[p.categorie] ?? '#7c828d'
  const basculer = async (i: number) => {
    const ok = !faites[i]
    vibrer(ok ? [10, 30, 10] : 6)
    await sauver(suivi(idEtape(cle, i), cle, aujourdhui(), ok ? 1 : 0))
    if (ok && n + 1 === p.etapes.length) celebrer(`${titre} terminé : ${p.titre} ! +${xpFin} XP`)
  }
  return (
    <div className="card" style={{ background: `linear-gradient(165deg, color-mix(in srgb, ${coul} 12%, var(--card)), var(--card) 60%)` }}>
      <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 10 }}>
        <Anneau valeur={Math.round((n / p.etapes.length) * 100)} couleur={coul} taille={70} titre="" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="small muted" style={{ letterSpacing: '.06em' }}>{titre.toUpperCase()} · GÉNÉRÉ</div>
          <div style={{ fontWeight: 600, fontSize: 17 }}>{p.emoji} {p.titre}</div>
          <div className="small muted">{n}/{p.etapes.length} étapes · ⏳ {jusqua(fin) === 0 ? 'dernier jour' : `${jusqua(fin)} jours restants`} · +{xpEtape} XP / étape</div>
        </div>
      </div>
      {p.etapes.map((e, i) => (
        <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '9px 0', borderTop: '1px solid var(--line)' }}>
          <button onClick={() => basculer(i)} style={{ display: 'flex', gap: 10, alignItems: 'center', flex: 1, minWidth: 0, textAlign: 'left' }}>
            <span style={{ width: 22, height: 22, flex: 'none', borderRadius: 7, display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 600,
              border: `2px solid ${faites[i] ? coul : 'var(--line)'}`, background: faites[i] ? coul : 'transparent', color: '#03140d' }}>{faites[i] ? '✓' : ''}</span>
            <span style={{ flex: 1, textDecoration: faites[i] ? 'line-through' : 'none', opacity: faites[i] ? 0.6 : 1, fontSize: 14.5 }}>{e}</span>
          </button>
          {faites[i] ? <span className="small muted">{dateCourte(faites[i]!)}</span> : <EpinglerEtape d={d} cle={cle} i={i} titre={e} categorie={p.categorie} actions={actions} />}
        </div>
      ))}
    </div>
  )
}

/* =========================================================================== */
export function Vie({ d, sauverSuivi, sauverObjectif }: { d: Donnees; sauverSuivi: (s: SuiviVie) => Promise<void>; sauverObjectif: (o: ObjectifVie) => Promise<void> }) {
  const jour = aujourdhui()
  const l = lundi(jour)
  const [fete, setFete] = useState<string | null>(null)
  const celebrer = (t: string) => { setFete(t); vibrer([20, 60, 20, 60, 80]); setTimeout(() => setFete(null), 3200) }
  const actions: ActionsVie = { sauverSuivi, sauverObjectif, celebrer }

  const stats = useMemo(() => statsVie(d), [d])
  const score = scoreJour(d, jour)
  const nbJour = missionsDuJour(jour, d).length
  const semaine = Array.from({ length: 7 }, (_, i) => decaler(jour, i - 6))
  const hebdos = missionsDeLaSemaine(l)

  const sauverJour = async (s: SuiviVie) => {
    await sauverSuivi(s)
    const apres = { ...d, vie_suivi: [...d.vie_suivi.filter((x) => x.id !== s.id), s] }
    if (s.valeur > 0 && scoreJour(apres, jour) === 1) celebrer(`Journée parfaite ! +${XP_VIE.journeeParfaite} XP bonus ✨`)
  }
  const plusUn = async (id: string, cible: number, avant: number, delta: number) => {
    const sid = idHebdo(id, jour)
    const actuel = d.vie_suivi.find((x) => x.id === sid)?.valeur ?? 0
    if (actuel + delta < 0) return
    vibrer(delta > 0 ? [10, 30, 10] : 6)
    await sauverSuivi(suivi(sid, id, jour, actuel + delta))
    if (delta > 0 && avant < cible && avant + 1 >= cible) celebrer(`Mission de la semaine réussie ! +${XP_VIE.hebdo} XP`)
  }

  return (
    <div>
      <AnimatePresence>{fete && <><Confettis /><motion.div className="toast" style={{ zIndex: 71, whiteSpace: 'normal', textAlign: 'center', maxWidth: '90vw' }} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>🎉 {fete}</motion.div></>}</AnimatePresence>
      <div className="page-sub">Tes missions, ta to-do et tes objectifs : tout est relié.</div>

      {/* --- Bilan des points --- */}
      <motion.div className="card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
        <Anneau couronne valeur={Math.round(score * 100)} couleur={score === 1 ? '#e6c178' : '#3ddc97'} taille={96} titre="JOURNÉE" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600 }}>{score === 1 ? '✨ Journée parfaite !' : `${Math.round(score * nbJour)}/${nbJour} missions`}</div>
          <div className="small muted">{stats.serie > 0 ? `🔥 ${stats.serie} journée${stats.serie > 1 ? 's' : ''} parfaite${stats.serie > 1 ? 's' : ''} d'affilée` : 'Fais une journée parfaite pour lancer ta série'}</div>
          <div className="small" style={{ margin: '4px 0 8px' }}>
            <span className="good">+{stats.gagne}</span> · <span className="bad">−{stats.perdu}</span> · <strong>{stats.xp} XP</strong>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, alignItems: 'end', height: 40 }}>
            {semaine.map((j) => {
              const s = j >= '2026-11-30' ? scoreJour(d, j) : 0
              return (
                <div key={j} style={{ textAlign: 'center' }}>
                  <motion.div initial={{ height: 0 }} animate={{ height: `${Math.max(3, s * 26)}px` }} transition={{ duration: 0.6 }}
                    style={{ borderRadius: 4, background: s === 1 ? '#e6c178' : j === jour ? '#3ddc97' : '#3ddc9788' }} />
                  <div style={{ fontSize: 9.5, color: j === jour ? 'var(--text)' : 'var(--muted)', marginTop: 2 }}>{LETTRES[new Date(j + 'T12:00').getDay()]}</div>
                </div>
              )
            })}
          </div>
        </div>
      </motion.div>

      <div style={{ marginTop: 10 }}><AnneauxMissions d={d} /></div>

      {/* --- Missions du jour --- */}
      <div className="row" style={{ marginTop: 26, marginBottom: 10 }}>
        <span className="section-title" style={{ margin: '0 4px' }}>Missions du jour</span>
        <span className="small muted"><button className="small" style={{ color: '#e6c178', fontWeight: 600, marginRight: 10 }} onClick={() => { vibrer(6); ouvrirArsenal('pouvoirs') }}>⚡ Pouvoirs</button>🔄 <Minuit /></span>
      </div>
      <MissionsDuJour d={d} sauver={sauverJour} />
      <p className="small muted" style={{ margin: '8px 4px 0' }}>+{XP_VIE.mission} XP par mission, +{XP_VIE.journeeParfaite} si tout est fait · {XP_VIE.rateJour} XP par mission ratée à minuit.</p>

      {/* --- Ma to-do --- */}
      <div className="row" style={{ marginTop: 26, marginBottom: 10 }}>
        <span className="section-title" style={{ margin: '0 4px' }}>Ma to-do</span>
        <span className="small muted">+{XP_VIE.tache} XP par tâche</span>
      </div>
      <MaTodo d={d} actions={actions} />

      {/* --- Missions de la semaine --- */}
      <div className="row" style={{ marginTop: 26, marginBottom: 10 }}>
        <span className="section-title" style={{ margin: '0 4px' }}>Missions de la semaine</span>
        <span className="small muted">⏳ {jusqua(decaler(l, 6)) === 0 ? 'dernier jour' : `${jusqua(decaler(l, 6))} j`}</span>
      </div>
      {hebdos.map((m) => {
        const n = compteHebdo(d, m, l), ok = n >= m.cible
        return (
          <div key={m.id} className="card" style={{ padding: '12px 14px' }}>
            <div className="row">
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 500 }}>{ok ? '✅' : m.emoji} {m.titre}{m.cible > 1 && !/^\d/.test(m.titre) ? ` ×${m.cible}` : ''}</div>
                <div className="small muted">{Math.min(n, 99)}/{m.cible} · <span style={{ color: CATEGORIES[m.categorie] }}>●</span> {m.categorie}{m.autoCompte ? ' · ⚡ automatique' : ''}</div>
              </div>
              {!m.autoCompte && (
                <div className="stepper" style={{ gap: 8 }}>
                  <button style={{ width: 34, height: 34 }} onClick={() => plusUn(m.id, m.cible, n, -1)}>−</button>
                  <motion.button whileTap={{ scale: 0.85 }} style={{ width: 44, height: 44, background: ok ? 'var(--green)' : 'var(--card-2)', color: ok ? '#03140d' : 'var(--text)', fontWeight: 600 }}
                    onClick={() => plusUn(m.id, m.cible, n, 1)}>+1</motion.button>
                </div>
              )}
            </div>
            <div style={{ marginTop: 10 }}><BarreAnimee part={n / m.cible} couleur={ok ? '#3ddc97' : CATEGORIES[m.categorie] ?? '#5aa9f0'} hauteur={6} /></div>
          </div>
        )
      })}
      <p className="small muted" style={{ margin: '8px 4px 0' }}>+{XP_VIE.hebdo} XP par mission, +{XP_VIE.semaineParfaite} si tout est réussi · {XP_VIE.rateHebdo} XP par mission ratée dimanche soir.</p>

      {/* --- Moyen et long terme --- */}
      <div className="section-title">Moyen terme</div>
      <CarteProjet d={d} p={defiDuMois(jour)} cle={`mois_${clePeriodeMois(jour)}`} fin={finMois(jour)} titre="Défi du mois"
        xpEtape={XP_VIE.etapeMois} xpFin={XP_VIE.mois} sauver={sauverSuivi} celebrer={celebrer} actions={actions} />
      <MesObjectifs d={d} type="moyen" actions={actions} />
      <div className="section-title">Long terme</div>
      <CarteProjet d={d} p={queteDeSaison(jour)} cle={`saison_${clePeriodeSaison(jour)}`} fin={finSaison(jour)} titre="Quête de la saison"
        xpEtape={XP_VIE.etapeSaison} xpFin={XP_VIE.saison} sauver={sauverSuivi} celebrer={celebrer} actions={actions} />
      <MesObjectifs d={d} type="long" actions={actions} />

      {/* --- Évolution --- */}
      <div className="section-title">Ton évolution</div>
      <Calendrier d={d} />
      <GraphiquesXp d={d} />

      {/* --- Récompenses --- */}
    </div>
  )
}

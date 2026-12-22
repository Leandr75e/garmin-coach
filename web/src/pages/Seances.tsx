import { useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { COULEURS } from '../components/Anneau'
import { EN_COURS, ModeSeance, type SeanceEnCours } from '../components/ModeSeance'
import { listeDouleurs } from '../lib/conseils'
import { aujourdhui, dateLongue, decaler, lundi, nb } from '../lib/dates'
import { analyseDuJour } from '../lib/jour'
import { adapter, etapes, HORAIRES, minSec, NOTE_JOUR, PLANNING, SEANCES, texteCible } from '../lib/programme'
import type { Donnees, Progression, SeanceFaite, SerieFaite } from '../lib/types'
import { vibrer } from '../lib/vibrer'
import { Glyphe, Monture } from '../components/Glyphe'
import { Progres } from './Progres'

const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']
const ICONE: Record<string, string> = { strength_training: '🤸', running: '🏃', soccer: '⚽', cycling: '🚴', walking: '🚶', hiking: '🥾' }
const NIVEAU = {
  complete: { txt: 'Séance complète', c: 'var(--green)' },
  allegee: { txt: 'Séance allégée', c: 'var(--yellow)' },
  remplacee: { txt: 'Remplacée par de la récup', c: 'var(--red)' },
} as const

const lireLocal = <T,>(cle: string): T | null => { try { const t = localStorage.getItem(cle); return t ? JSON.parse(t) : null } catch { return null } }

export type VueSport = 'entrainement' | 'progres'

/** Onglet Sport : ton entraînement (plan, séance du jour, historique) et tes progrès (objectifs, paliers, records) */
export function Seances({ d, vue, setVue, sauverSeance, sauverProgression }: {
  d: Donnees; vue: VueSport; setVue: (v: VueSport) => void
  sauverSeance: (s: SeanceFaite, c: Progression[]) => Promise<void>; sauverProgression: (p: Progression) => Promise<void>
}) {
  return (
    <div>
      <h1 className="page-title">Sport</h1>
      <div className="seg" style={{ display: 'flex', margin: '10px 0 14px' }}>
        {([['entrainement', 'Entraînement'], ['progres', 'Progrès']] as const).map(([v, nom]) => (
          <button key={v} className={vue === v ? 'on' : ''} style={{ flex: 1, padding: '9px 6px', fontSize: 14 }}
            onClick={() => { vibrer(6); setVue(v); window.scrollTo({ top: 0 }) }}>{nom}</button>
        ))}
      </div>
      <motion.div key={vue} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
        {vue === 'entrainement' ? <Entrainement d={d} sauverSeance={sauverSeance} /> : <Progres d={d} enregistrer={sauverProgression} />}
      </motion.div>
    </div>
  )
}

function Entrainement({ d, sauverSeance }: { d: Donnees; sauverSeance: (s: SeanceFaite, c: Progression[]) => Promise<void> }) {
  const jour = aujourdhui()
  const jsem = new Date(jour + 'T12:00').getDay()
  const cleSemaine = `garmin-coach-plan-${lundi(jour)}`
  const a = analyseDuJour(d)

  // Plan B proposé tout seul le dimanche après une soirée ou un run nocturne
  const runNocturne = d.activites.some((x) => x.type === 'running' &&
    ((x.jour === decaler(jour, -1) && x.debut.slice(11, 13) >= '20') || (x.jour === jour && x.debut.slice(11, 13) < '07')))
  const planAuto: 'A' | 'B' = jsem === 0 && (a.qcm?.nuit_blanche || (a.qcm?.alcool_verres ?? 0) > 0 || runNocturne) ? 'B' : 'A'
  const [plan, setPlanState] = useState<'A' | 'B'>(lireLocal<'A' | 'B'>(cleSemaine) ?? planAuto)
  const setPlan = (p: 'A' | 'B') => { vibrer(); setPlanState(p); try { localStorage.setItem(cleSemaine, JSON.stringify(p)) } catch { /* rien */ } }

  const [enCours, setEnCours] = useState<SeanceEnCours | null>(null)
  const [aReprendre, setAReprendre] = useState<SeanceEnCours | null>(lireLocal<SeanceEnCours>(EN_COURS))
  const [ouvert, setOuvert] = useState<string | null>(null)

  const cleDuJour = PLANNING[plan][jsem]
  const douleurCali = (a.qcm?.douleur_intensite ?? 0) >= 4 && listeDouleurs(a.qcm?.douleurs).some((z) => ['poignets', 'coudes', 'épaules'].includes(z))
  const adaptation = cleDuJour ? adapter(SEANCES[cleDuJour], {
    couleur: a.recup?.couleur ?? null, effortMax: a.effortMax, douleurCali, planBDimanche: plan === 'B' && jsem === 0,
  }) : null
  const faiteAujourdhui = d.seances.filter((s) => s.jour === jour)

  const commencer = () => {
    if (!adaptation) return
    vibrer([10, 30, 10])
    setEnCours({ seance: adaptation.seance, plan, debut: new Date().toISOString(), idx: 0, resultats: [] })
  }

  const semaine = Array.from({ length: 7 }, (_, i) => decaler(lundi(jour), i))
  const historique = [...d.seances].sort((x, y) => y.debut.localeCompare(x.debut)).slice(0, 15)
  const activites = d.activites.filter((x) => x.type !== 'meditation').sort((x, y) => y.debut.localeCompare(x.debut)).slice(0, 15)

  return (
    <div>
      <AnimatePresence>
        {enCours && <ModeSeance depart={enCours} d={d} enregistrer={sauverSeance} fermer={() => { setEnCours(null); setAReprendre(lireLocal(EN_COURS)) }} />}
      </AnimatePresence>

      <div className="row" style={{ marginBottom: 14 }}>
        <div className="small muted">{plan === 'A' ? 'Week-end calme' : 'Soirée + run le samedi soir'}{planAuto === 'B' && plan === 'B' ? ' · proposé automatiquement' : ''}</div>
        <div className="seg">
          {(['A', 'B'] as const).map((p) => <button key={p} className={plan === p ? 'on' : ''} onClick={() => setPlan(p)}>Plan {p}</button>)}
        </div>
      </div>

      {aReprendre && !enCours && (
        <motion.div className="advice warn" initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ marginBottom: 12 }}>
          <Glyphe nom="pause" couleur="var(--yellow)" taille={20} />
          <div style={{ flex: 1 }}>
            Séance en cours : <strong>{aReprendre.seance.nom}</strong> ({aReprendre.idx}/{etapes(aReprendre.seance).length} séries)
            <div className="row" style={{ marginTop: 10, gap: 8 }}>
              <button className="btn" style={{ padding: 10, fontSize: 14 }} onClick={() => setEnCours(aReprendre)}>Reprendre</button>
              <button className="btn ghost" style={{ padding: 10, fontSize: 14 }} onClick={() => { localStorage.removeItem(EN_COURS); setAReprendre(null) }}>Abandonner</button>
            </div>
          </div>
        </motion.div>
      )}

      {/* --- La séance du jour --- */}
      {adaptation ? (
        <motion.div className="card" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
          style={{ background: `linear-gradient(160deg, color-mix(in srgb, ${NIVEAU[adaptation.niveau].c} 14%, var(--card)), var(--card) 60%)`, padding: 18 }}>
          <div className="small muted">Aujourd'hui, {HORAIRES[jsem] || 'quand tu veux'}</div>
          <div className="row" style={{ alignItems: 'flex-start', marginTop: 6 }}>
            <h2 style={{ margin: 0, fontSize: 25, fontWeight: 250, letterSpacing: '-0.02em', lineHeight: 1.2 }}>{adaptation.seance.nom}</h2>
            <Monture couleur={NIVEAU[adaptation.niveau].c} taille={52}>{adaptation.seance.emoji}</Monture>
          </div>
          <div className="chips" style={{ margin: '10px 0' }}>
            <span className="badge" style={{ color: NIVEAU[adaptation.niveau].c }}>{NIVEAU[adaptation.niveau].txt}</span>
            <span className="badge">~{adaptation.seance.duree} min</span>
            <span className="badge">{etapes(adaptation.seance).length} séries</span>
            {a.recup && <span className="badge" style={{ color: COULEURS[a.recup.couleur] }}>récup {a.recup.score} %</span>}
          </div>
          <p className="small" style={{ margin: '0 0 6px', lineHeight: 1.45 }}>{adaptation.seance.objectif}</p>
          <p className="small muted" style={{ margin: '0 0 12px' }}>Pourquoi : {adaptation.raisons.join(' · ')}.</p>

          {adaptation.seance.exercices.map((e, i) => (
            <motion.div key={e.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.05 }}
              onClick={() => setOuvert(ouvert === e.id ? null : e.id)} style={{ padding: '10px 0', borderTop: '1px solid var(--line)', cursor: 'pointer' }}>
              <div className="row">
                <span style={{ fontWeight: 500 }}>{e.nom}</span>
                <span className="small muted" style={{ whiteSpace: 'nowrap' }}>{e.series} × {texteCible(e)}{e.parBras ? ' /bras' : ''}</span>
              </div>
              <AnimatePresence>
                {ouvert === e.id && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
                    <p className="small muted" style={{ margin: '6px 0 0', lineHeight: 1.45 }}>{e.consigne} <br />Repos : {minSec(e.repos)}.</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          ))}

          {faiteAujourdhui.length > 0 ? (
            <div className="advice" style={{ marginTop: 12 }}><Glyphe nom="coche" couleur="var(--green)" taille={20} /><span>Séance faite aujourd'hui. Bien joué ! Pense à t'étirer et à manger des protéines.</span></div>
          ) : (
            <motion.button className="btn" style={{ marginTop: 14 }} whileTap={{ scale: 0.97 }} onClick={commencer}>Commencer la séance</motion.button>
          )}
        </motion.div>
      ) : (
        <motion.div className="card" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} style={{ padding: 18 }}>
          <div className="small muted">Aujourd'hui</div>
          <h2 style={{ margin: '6px 0', fontSize: 24 }}>Repos</h2>
          <p className="small muted" style={{ margin: 0 }}>{NOTE_JOUR[plan][jsem] || 'Repos complet.'} Le repos fait partie du programme : c'est là que tes tendons s'adaptent.</p>
          <button className="btn ghost" style={{ marginTop: 14 }} onClick={() => { vibrer(); setEnCours({ seance: SEANCES.recup, plan, debut: new Date().toISOString(), idx: 0, resultats: [] }) }}>
            Faire 20 min de récup active (facultatif)
          </button>
        </motion.div>
      )}

      {/* --- La semaine --- */}
      <div className="section-title">Ma semaine</div>
      <div className="card" style={{ padding: '6px 16px' }}>
        {semaine.map((j) => {
          const js = new Date(j + 'T12:00').getDay()
          const cle = PLANNING[plan][js]
          const faite = d.seances.some((s) => s.jour === j) || d.activites.some((x) => x.jour === j && x.type === 'strength_training')
          const passe = j < jour
          return (
            <div key={j} className="row" style={{ padding: '10px 0', borderBottom: js === 0 ? 'none' : '1px solid var(--line)', opacity: passe && !faite ? 0.45 : 1 }}>
              <span style={{ width: 82, fontWeight: j === jour ? 600 : 400, color: j === jour ? 'var(--accent)' : undefined }}>{JOURS[js]}</span>
              <span className="small" style={{ flex: 1 }}>{cle ? SEANCES[cle].nom.split(' · ')[0] : <span className="muted">{js === 6 && plan === 'B' ? 'Soirée + run' : 'Repos'}</span>}</span>
              <span className="small muted">{faite ? <Glyphe nom="coche" couleur="var(--green)" taille={17} trait={2.2} /> : cle ? HORAIRES[js] : ''}</span>
            </div>
          )
        })}
      </div>

      {/* --- Historique --- */}
      {historique.length > 0 && <Deroulable titre="Séances faites" total={historique.length}>{(tout) => <>
        {(tout ? historique : historique.slice(0, APERCU)).map((s) => {
          const series: SerieFaite[] = (() => { try { return JSON.parse(s.details) } catch { return [] } })()
          const garmin = d.activites.find((x) => x.jour === s.jour && x.type === 'strength_training')
          return (
            <div key={s.id} className="card">
              <div className="row"><strong style={{ fontWeight: 500 }}>{s.nom}</strong><span className="small muted">{s.debut.slice(11, 16)}</span></div>
              <div className="small muted cap">{dateLongue(s.jour)}</div>
              <div className="chips" style={{ marginTop: 10 }}>
                <span className="badge">{nb(s.duree_min)} min</span>
                <span className="badge">{series.length} séries</span>
                {s.rpe && <span className="badge">ressenti {s.rpe}/10</span>}
                {garmin?.fc_moy && <span className="badge">{garmin.fc_moy} bpm moy</span>}
              </div>
              {s.note && <p className="small muted" style={{ marginBottom: 0 }}>{s.note}</p>}
            </div>
          )
        })}
      </>}</Deroulable>}

      {activites.length > 0 && (
        <Deroulable titre="Activités de la montre" total={activites.length}>
          {(tout) => (
            <div className="card" style={{ padding: '4px 14px' }}>
              {(tout ? activites : activites.slice(0, APERCU)).map((x, i) => (
                <div key={x.id} className="list-item" style={{ padding: '10px 0', borderTop: i ? '1px solid var(--line)' : 'none' }}>
                  <Monture couleur="#5aa9f0" taille={42}>{ICONE[x.type] ?? '🏅'}</Monture>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="row"><strong>{x.type === 'strength_training' ? 'Calisthénie' : x.type === 'running' ? 'Course' : x.nom}</strong><span className="small muted">{x.debut.slice(11, 16)}</span></div>
                    <div className="small muted"><span className="cap" style={{ display: 'inline-block' }}>{dateLongue(x.jour)}</span> · {nb(x.duree_min)} min{x.distance_km ? ` · ${nb(x.distance_km, 1)} km` : ''}{x.fc_moy ? ` · ${x.fc_moy} bpm` : ''}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Deroulable>
      )}
    </div>
  )
}

const APERCU = 3

/** Une liste d'historique repliée : les 3 plus récents, le reste se déroule d'un tap */
function Deroulable({ titre, total, children }: { titre: string; total: number; children: (tout: boolean) => ReactNode }) {
  const [tout, setTout] = useState(false)
  const repliable = total > APERCU
  return (
    <>
      <div className="row" style={{ alignItems: 'baseline' }}>
        <div className="section-title">{titre}</div>
        {repliable && (
          <button className="small" style={{ color: 'var(--accent)', padding: '4px 0' }}
            onClick={() => { vibrer(6); setTout(!tout) }}>{tout ? 'Réduire' : `Tout voir (${total})`}</button>
        )}
      </div>
      <motion.div layout transition={{ duration: 0.25 }}>
        {children(tout || !repliable)}
      </motion.div>
    </>
  )
}

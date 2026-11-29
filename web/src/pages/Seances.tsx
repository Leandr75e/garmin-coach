import { motion } from 'motion/react'
import { dateLongue, decaler, nb } from '../lib/dates'
import type { Donnees } from '../lib/types'

const ICONE: Record<string, string> = {
  strength_training: '🤸', running: '🏃', soccer: '⚽', cycling: '🚴', walking: '🚶', hiking: '🥾', swimming: '🏊',
}
const nomType = (t: string) => (t === 'strength_training' ? 'Calisthénie' : t === 'running' ? 'Course' : t === 'soccer' ? 'Foot' : t.replace(/_/g, ' '))

export function Seances({ d }: { d: Donnees }) {
  const seances = d.activites.filter((a) => a.type !== 'meditation').sort((a, b) => b.debut.localeCompare(a.debut)).slice(0, 30)
  // L'effort ressenti est noté dans le QCM du lendemain
  const qcmDuLendemain = (jour: string) => d.journal.find((j) => j.jour === decaler(jour, 1))

  return (
    <div>
      <h1 className="page-title">Séances</h1>
      <div className="page-sub">Tes 30 dernières activités</div>
      {seances.length === 0 && <p className="muted">Aucune séance enregistrée.</p>}
      {seances.map((a, i) => {
        const q = qcmDuLendemain(a.jour)
        const effort = d.effort.find((e) => e.jour === a.jour)
        return (
          <motion.div key={a.id} className="card" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(i, 10) * 0.04 }}>
            <div className="list-item">
              <div className="ico">{ICONE[a.type] ?? '🏅'}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="row">
                  <strong style={{ textTransform: 'capitalize' }}>{q?.seance_hier && q.seance_hier !== 'aucune' ? q.seance_hier : nomType(a.type)}</strong>
                  <span className="small muted">{a.debut.slice(11, 16)}</span>
                </div>
                <div className="small muted cap">{dateLongue(a.jour)}</div>
              </div>
            </div>
            <div className="chips" style={{ marginTop: 12 }}>
              <span className="badge">⏱ {nb(a.duree_min)} min</span>
              {a.distance_km ? <span className="badge">📍 {nb(a.distance_km, 1)} km</span> : null}
              {a.fc_moy ? <span className="badge">❤️ {a.fc_moy} bpm moy · {a.fc_max} max</span> : null}
              {q?.rpe_hier ? <span className="badge">💪 ressenti {q.rpe_hier}/10</span> : null}
              {effort ? <span className="badge">🔥 effort du jour {nb(effort.score, 1)}/21</span> : null}
            </div>
          </motion.div>
        )
      })}
    </div>
  )
}

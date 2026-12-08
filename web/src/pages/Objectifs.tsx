import { motion } from 'motion/react'
import type { Donnees, ObjectifVie, Progression, SuiviVie } from '../lib/types'
import { scoreJour } from '../lib/vie'
import { aujourdhui } from '../lib/dates'
import { vibrer } from '../lib/vibrer'
import { Progres } from './Progres'
import { Vie } from './Vie'

export type VueObjectifs = 'missions' | 'sport'

/** Onglet Objectifs : tes missions de vie (imposées) et tes objectifs sportifs, au même endroit */
export function Objectifs({ d, vue, setVue, sauverSuivi, sauverObjectif, sauverProgression }: {
  d: Donnees; vue: VueObjectifs; setVue: (v: VueObjectifs) => void
  sauverSuivi: (s: SuiviVie) => Promise<void>; sauverObjectif: (o: ObjectifVie) => Promise<void>; sauverProgression: (p: Progression) => Promise<void>
}) {
  const score = Math.round(scoreJour(d, aujourdhui()) * 100)
  return (
    <div>
      <h1 className="page-title">Objectifs</h1>
      <div className="seg" style={{ display: 'flex', margin: '10px 0 14px' }}>
        {([['missions', `🎯 Missions · ${score} %`], ['sport', '🏆 Sport']] as const).map(([v, nom]) => (
          <button key={v} className={vue === v ? 'on' : ''} style={{ flex: 1, padding: '9px 6px', fontSize: 14 }}
            onClick={() => { vibrer(6); setVue(v); window.scrollTo({ top: 0 }) }}>{nom}</button>
        ))}
      </div>
      <motion.div key={vue} initial={{ opacity: 0, x: vue === 'sport' ? 16 : -16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.2 }}>
        {vue === 'missions' ? <Vie d={d} sauverSuivi={sauverSuivi} sauverObjectif={sauverObjectif} /> : <Progres d={d} enregistrer={sauverProgression} />}
      </motion.div>
    </div>
  )
}

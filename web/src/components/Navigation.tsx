import { motion } from 'motion/react'
import { vibrer } from '../lib/vibrer'
import { Glyphe, type NomGlyphe } from './Glyphe'

export type Onglet = 'jour' | 'seances' | 'objectifs' | 'bilan' | 'profil'

const ICONES: Record<Onglet, NomGlyphe> = { jour: 'jour', seances: 'force', objectifs: 'missions', bilan: 'bilan', profil: 'pierre' }
const NOMS: Record<Onglet, string> = { jour: "Aujourd'hui", seances: 'Sport', objectifs: 'Missions', bilan: 'Bilan', profil: 'Profil' }

export function Navigation({ actif, choisir, pastille }: { actif: Onglet; choisir: (o: Onglet) => void; pastille?: Onglet[] }) {
  return (
    <nav className="nav">
      <div className="nav-inner">
        {(Object.keys(NOMS) as Onglet[]).map((o) => (
          <button key={o} className={actif === o ? 'active' : ''} onClick={() => { if (o !== actif) vibrer(6); choisir(o) }}>
            {actif === o && <motion.div layoutId="pill" className="pill" transition={{ type: 'spring', stiffness: 500, damping: 35 }} />}
            <Glyphe nom={ICONES[o]} taille={22} trait={1.6} />
            {NOMS[o]}
            {pastille?.includes(o) && (
              <span style={{ position: 'absolute', top: 4, right: '28%', width: 7, height: 7, borderRadius: 9, background: 'var(--red)' }} />
            )}
          </button>
        ))}
      </div>
    </nav>
  )
}

import { motion } from 'motion/react'
import { vibrer } from '../lib/vibrer'

export type Onglet = 'jour' | 'qcm' | 'seances' | 'progres' | 'vie' | 'bilan'

const ICONES: Record<Onglet, string> = {
  jour: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-5a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  qcm: 'M9 11l3 3 8-8M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9',
  seances: 'M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11',
  progres: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  vie: 'M12 21v-9m0 0C12 7 8.5 4 4 4c0 4.5 3.5 8 8 8Zm0 2c0-4 3-7 8-7 0 4-3 7-8 7Z',
  bilan: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
}
const NOMS: Record<Onglet, string> = { jour: "Aujourd'hui", qcm: 'QCM', seances: 'Séances', progres: 'Progrès', vie: 'Vie', bilan: 'Bilan' }

export function Navigation({ actif, choisir, pastille }: { actif: Onglet; choisir: (o: Onglet) => void; pastille?: Onglet[] }) {
  return (
    <nav className="nav">
      <div className="nav-inner">
        {(Object.keys(NOMS) as Onglet[]).map((o) => (
          <button key={o} className={actif === o ? 'active' : ''} onClick={() => { if (o !== actif) vibrer(6); choisir(o) }}>
            {actif === o && <motion.div layoutId="pill" className="pill" transition={{ type: 'spring', stiffness: 500, damping: 35 }} />}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d={ICONES[o]} />
            </svg>
            {NOMS[o]}
            {pastille?.includes(o) && (
              <span style={{ position: 'absolute', top: 4, right: '28%', width: 8, height: 8, borderRadius: 9, background: 'var(--red)' }} />
            )}
          </button>
        ))}
      </div>
    </nav>
  )
}

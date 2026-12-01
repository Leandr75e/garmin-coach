import { motion } from 'motion/react'
import { vibrer } from '../lib/vibrer'

export type Onglet = 'jour' | 'seances' | 'objectifs' | 'bilan' | 'profil'

const ICONES: Record<Onglet, string> = {
  jour: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  seances: 'M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11',
  objectifs: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-4a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0-4a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
  bilan: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  profil: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 9c0-4 3.6-6 8-6s8 2 8 6',
}
const NOMS: Record<Onglet, string> = { jour: "Aujourd'hui", seances: 'Séances', objectifs: 'Objectifs', bilan: 'Bilan', profil: 'Profil' }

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

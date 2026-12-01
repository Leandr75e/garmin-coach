import { useMemo, useState } from 'react'
import { CarteNiveau, GrilleBadges, SalleTrophees } from '../components/Recompenses'
import { ReglagesNotifications } from '../components/ReglagesNotifications'
import { badges, trophees } from '../lib/gamification'
import type { Donnees } from '../lib/types'
import { vibrer } from '../lib/vibrer'

/** Onglet Profil : ton niveau, tes trophées et badges (sport + vie), tes réglages */
export function Profil({ d, testerNotification, deconnecter }: { d: Donnees; testerNotification?: () => Promise<void>; deconnecter?: () => void }) {
  const [domaine, setDomaine] = useState<'sport' | 'vie'>('sport')
  const listeTrophees = useMemo(() => trophees(d), [d])
  const listeBadges = useMemo(() => badges(d), [d])
  const tr = listeTrophees.filter((x) => x.domaine === domaine)
  const ba = listeBadges.filter((b) => (b.domaine ?? 'sport') === domaine)
  const obtenus = listeBadges.filter((b) => b.ok).length
  return (
    <div>
      <h1 className="page-title">Profil</h1>
      <div className="page-sub">{obtenus} badge{obtenus > 1 ? 's' : ''} sur {listeBadges.length} · {listeTrophees.filter((x) => x.valeur >= x.seuils[0]).length} trophées débloqués</div>
      <CarteNiveau d={d} />

      <div className="seg" style={{ display: 'flex', margin: '22px 0 4px' }}>
        {([['sport', '🏋️ Sport'], ['vie', '🌱 Vie']] as const).map(([v, nom]) => (
          <button key={v} className={domaine === v ? 'on' : ''} style={{ flex: 1, padding: '8px 6px' }} onClick={() => { vibrer(6); setDomaine(v) }}>{nom}</button>
        ))}
      </div>
      <div className="section-title">Salle des trophées</div>
      <SalleTrophees liste={tr} />
      <div className="section-title">Badges · {ba.filter((b) => b.ok).length}/{ba.length}</div>
      <GrilleBadges liste={ba} />

      <div className="section-title">Réglages</div>
      <ReglagesNotifications tester={testerNotification} />
      {deconnecter && <button className="btn ghost" style={{ marginTop: 16 }} onClick={deconnecter}>Se déconnecter</button>}
    </div>
  )
}

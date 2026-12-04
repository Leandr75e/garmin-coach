import { useEffect, useMemo, useState } from 'react'
import { Celebration, CarteNiveau, GrilleBadges, Presque, SalleTrophees } from '../components/Recompenses'
import { lireDeblocages, noterDeblocages, type Deblocages, type Nouveaute } from '../lib/deblocages'
import { ReglagesNotifications } from '../components/ReglagesNotifications'
import { ReglagesMontre } from '../components/ReglagesMontre'
import { badges, RARETES, trophees } from '../lib/gamification'
import { MondeApercu } from '../components/Monde'
import { enregistrerDeblocages } from '../lib/data'
import type { Donnees } from '../lib/types'
import { vibrer } from '../lib/vibrer'

/** Onglet Profil : ton niveau, tes trophées et badges (sport + vie), tes réglages */
export function Profil({ d, testerNotification, deconnecter, voirMonde }: { d: Donnees; testerNotification?: () => Promise<void>; deconnecter?: () => void; voirMonde?: () => void }) {
  const [domaine, setDomaine] = useState<'sport' | 'vie'>('sport')
  const listeTrophees = useMemo(() => trophees(d), [d])
  const listeBadges = useMemo(() => badges(d), [d])
  const tr = listeTrophees.filter((x) => x.domaine === domaine)
  const ba = listeBadges.filter((b) => (b.domaine ?? 'sport') === domaine)
  const obtenus = listeBadges.filter((b) => b.ok).length
  // Ce qui a été débloqué depuis ta dernière visite : on le fête
  const [dates, setDates] = useState<Deblocages>(() => lireDeblocages(d.deblocages) ?? {})
  const [nouveautes, setNouveautes] = useState<Nouveaute[]>([])
  useEffect(() => {
    const r = noterDeblocages(listeBadges, listeTrophees, (b) => RARETES[b.rarete].couleur, d.deblocages)
    setDates(r.dates)
    // Sauvegarde en ligne de ce qui manque (sans réseau : réessayé à la prochaine ouverture du Profil)
    enregistrerDeblocages(r.aEnvoyer).catch(() => { /* hors ligne : plus tard */ })
    if (r.nouveautes.length) { setNouveautes(r.nouveautes); vibrer([20, 60, 20, 60, 80]) }
  }, [listeBadges, listeTrophees, d.deblocages])
  return (
    <div>
      <h1 className="page-title">Profil</h1>
      <div className="page-sub">{obtenus} badge{obtenus > 1 ? 's' : ''} sur {listeBadges.length} · {listeTrophees.filter((x) => x.valeur >= x.seuils[0]).length} trophées débloqués</div>
      <CarteNiveau d={d} />
      <MondeApercu d={d} voir={voirMonde} />

      <div className="section-title">Presque !</div>
      <Presque badges={listeBadges} trophees={listeTrophees} />

      <div className="seg" style={{ display: 'flex', margin: '22px 0 4px' }}>
        {([['sport', '🏋️ Sport'], ['vie', '🌱 Vie']] as const).map(([v, nom]) => (
          <button key={v} className={domaine === v ? 'on' : ''} style={{ flex: 1, padding: '8px 6px' }} onClick={() => { vibrer(6); setDomaine(v) }}>{nom}</button>
        ))}
      </div>
      <div className="section-title">Salle des trophées</div>
      <SalleTrophees liste={tr} dates={dates} />
      <div className="section-title">Badges · {ba.filter((b) => b.ok).length}/{ba.length}</div>
      <GrilleBadges liste={ba} dates={dates} />

      <div className="section-title">Réglages</div>
      <ReglagesNotifications tester={testerNotification} />
      <ReglagesMontre />
      <Celebration liste={nouveautes} fermer={() => setNouveautes([])} />
      {deconnecter && <button className="btn ghost" style={{ marginTop: 16 }} onClick={deconnecter}>Se déconnecter</button>}
    </div>
  )
}

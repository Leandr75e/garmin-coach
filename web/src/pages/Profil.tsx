import { useEffect, useMemo, useRef, useState } from 'react'
import { Celebration, Collections, EditionLimitee, GrilleBadges, Presque, SalleTrophees, SuccesCaches } from '../components/Recompenses'
import { succes } from '../lib/succes'
import { COSMETIQUES, cosmetique, cosmetiquesDebloques } from '../lib/arsenal'
import { CarteNiveau } from '../components/Personnage'
import { lireDeblocages, noterDeblocages, type Deblocages, type Nouveaute } from '../lib/deblocages'
import { ReglagesNotifications } from '../components/ReglagesNotifications'
import { ReglagesMontre } from '../components/ReglagesMontre'
import { badges, collections, RARETES, trophees } from '../lib/gamification'
import { ArsenalApercu } from '../components/Arsenal'
import { enregistrerDeblocages } from '../lib/data'
import type { Donnees, ObjectifVie } from '../lib/types'
import { vibrer } from '../lib/vibrer'

/** Onglet Profil : ton niveau, tes trophées et badges (sport + vie), tes réglages */
type VueProfil = 'trophees' | 'badges' | 'reglages'

export function Profil({ d, sauverObjectif, testerNotification, deconnecter }: { d: Donnees; sauverObjectif?: (o: ObjectifVie) => Promise<void>; testerNotification?: () => Promise<void>; deconnecter?: () => void }) {
  const [vue, setVue] = useState<VueProfil>('trophees')
  const [domaine, setDomaine] = useState<'sport' | 'vie'>('sport')
  const listeTrophees = useMemo(() => trophees(d), [d])
  const listeBadges = useMemo(() => badges(d), [d])
  const listeCollections = useMemo(() => collections(listeBadges), [listeBadges])
  const listeSucces = useMemo(() => succes(d), [d])
  // Succès cachés et styles débloqués : fêtés eux aussi
  const autres = useMemo(() => {
    const debloques = cosmetiquesDebloques(d)
    return [
      ...listeSucces.filter((s) => s.ok).map((s) => {
        const c = s.recompense ? cosmetique(s.recompense) : undefined
        return { cle: `s:${s.id}`, n: { id: `s-${s.id}`, emoji: s.emoji, titre: s.nom, couleur: RARETES[s.rarete].couleur, rang: 9,
          sous: `Succès caché découvert · +${s.pieces} 🪙${c ? ` · ${c.slot === 'theme' ? 'thème' : c.slot === 'cadre' ? 'cadre' : 'titre'} « ${c.nom} » débloqué` : ''}` } }
      }),
      ...COSMETIQUES.filter((c) => c.deblocage && c.deblocage.type !== 'succes' && debloques.has(c.id)).map((c) => ({ cle: `u:${c.id}`,
        n: { id: `u-${c.id}`, emoji: c.slot === 'theme' ? '🎨' : c.slot === 'cadre' ? '💍' : '🏷️', titre: `${c.slot === 'theme' ? 'Thème' : c.slot === 'cadre' ? 'Cadre' : 'Titre'} « ${c.nom} »`,
          sous: `Débloqué (${c.deblocage!.texte}) · à porter dans l'Arsenal › Style`, couleur: RARETES[c.rarete].couleur, rang: 7 } })),
    ]
  }, [d, listeSucces])
  const [collection, setCollection] = useState<string | null>(null)
  const refBadges = useRef<HTMLDivElement>(null)
  const tr = listeTrophees.filter((x) => x.domaine === domaine)
  const ba = listeBadges.filter((b) => (b.domaine ?? 'sport') === domaine && !b.limite)
  const cols = listeCollections.filter((c) => c.domaine === domaine)
  const obtenus = listeBadges.filter((b) => b.ok).length
  const choisirCollection = (id: string | null) => {
    setCollection(id)
    if (id) setTimeout(() => refBadges.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }
  // Ce qui a été débloqué depuis ta dernière visite : on le fête
  const [dates, setDates] = useState<Deblocages>(() => lireDeblocages(d.deblocages) ?? {})
  const [nouveautes, setNouveautes] = useState<Nouveaute[]>([])
  useEffect(() => {
    const r = noterDeblocages(listeBadges, listeTrophees, (b) => RARETES[b.rarete].couleur, d.deblocages, listeCollections, autres)
    setDates(r.dates)
    // Sauvegarde en ligne de ce qui manque (sans réseau : réessayé à la prochaine ouverture du Profil)
    enregistrerDeblocages(r.aEnvoyer).catch(() => { /* hors ligne : plus tard */ })
    if (r.nouveautes.length) { setNouveautes(r.nouveautes); vibrer([20, 60, 20, 60, 80]) }
  }, [listeBadges, listeTrophees, listeCollections, d.deblocages, autres])
  return (
    <div>
      <h1 className="page-title">Profil</h1>
      <div className="page-sub">{obtenus} badge{obtenus > 1 ? 's' : ''} sur {listeBadges.length} · {listeTrophees.filter((x) => x.valeur >= x.seuils[0]).length} trophées · {listeCollections.filter((c) => c.complete).length}/{listeCollections.length} collections</div>
      <CarteNiveau d={d} liste={listeBadges} adopter={sauverObjectif} />
      <ArsenalApercu d={d} />

      <div className="seg" style={{ display: 'flex', margin: '22px 0 6px' }}>
        {([['trophees', '🏆 Trophées'], ['badges', '🎖️ Badges'], ['reglages', '⚙️ Réglages']] as const).map(([v, nom]) => (
          <button key={v} className={vue === v ? 'on' : ''} style={{ flex: 1, padding: '9px 4px', fontSize: 13.5 }} onClick={() => { vibrer(6); setVue(v) }}>{nom}</button>
        ))}
      </div>
      {vue !== 'reglages' && (
        <div className="chips" style={{ margin: '10px 0 0' }}>
          {([['sport', '🏋️ Sport'], ['vie', '🌱 Vie']] as const).map(([v, nom]) => (
            <button key={v} className={`chip${domaine === v ? ' on' : ''}`} onClick={() => { vibrer(6); setDomaine(v); setCollection(null) }}>{nom}</button>
          ))}
        </div>
      )}

      {vue === 'trophees' && <>
        <div className="section-title">Salle des trophées</div>
        <SalleTrophees liste={tr} dates={dates} />
        <div className="section-title">Presque !</div>
        <Presque badges={listeBadges} trophees={listeTrophees} />
      </>}

      {vue === 'badges' && <>
        <div className="section-title">Édition limitée</div>
        <EditionLimitee liste={listeBadges} dates={dates} />
        <div className="section-title">Succès cachés · {listeSucces.filter((s) => s.ok).length}/{listeSucces.length}</div>
        <SuccesCaches liste={listeSucces} dates={dates} />
        <div className="section-title">Collections · {cols.filter((c) => c.complete).length}/{cols.length}</div>
        <Collections liste={cols} choisie={collection} choisir={choisirCollection} />
        <div ref={refBadges} className="section-title" style={{ scrollMarginTop: 16 }}>Badges · {ba.filter((b) => b.ok).length}/{ba.length}</div>
        <GrilleBadges liste={ba} dates={dates} collection={collection} effacerCollection={() => setCollection(null)} />
      </>}

      {vue === 'reglages' && <>
        <div className="section-title">Notifications</div>
        <ReglagesNotifications tester={testerNotification} />
        <div className="section-title">Montre</div>
        <ReglagesMontre />
        {deconnecter && <button className="btn ghost" style={{ marginTop: 16 }} onClick={deconnecter}>Se déconnecter</button>}
      </>}
      <Celebration liste={nouveautes} fermer={() => setNouveautes([])} />
    </div>
  )
}

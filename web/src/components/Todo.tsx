import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Anneau } from './Anneau'
import { Fiche } from './Fiche'
import { aujourdhui, dateCourte, lundi } from '../lib/dates'
import type { Donnees, ObjectifVie, SuiviVie } from '../lib/types'
import { CATEGORIES, cleObjectif, etapesDe, etapesFaitesPerso, idEtape, PLAFOND_TACHES, suivi, tachesPayeesRestantes, XP_VIE, xpObjectifPerso, xpTaches } from '../lib/vie'
import {
  analyserListe, cibles, cocherTache, creerDepuis, echeancePour, echeanceType, type Proposition, HORIZONS, idees, lienTexte, nouvelleTache, nouvelObjectif, taches, type Cible, type Horizon, type Lien, type Tache,
} from '../lib/todo'
import { vibrer } from '../lib/vibrer'
import { objectifsRadar } from '../lib/caracteristiques'
import { ObjectifsRadar } from './ObjectifsRadar'

export interface ActionsVie {
  sauverSuivi: (s: SuiviVie) => Promise<void>
  sauverObjectif: (o: ObjectifVie) => Promise<void>
  celebrer: (t: string) => void
}
const jusqua = (fin: string) => Math.max(0, Math.round((new Date(fin + 'T23:59').getTime() - new Date(aujourdhui() + 'T12:00').getTime()) / 86400000))

/** Une case à cocher ronde */
function Case({ ok, couleur = 'var(--green)', onClick }: { ok: boolean; couleur?: string; onClick: () => void }) {
  return (
    <motion.button whileTap={{ scale: 0.8 }} onClick={onClick} aria-label={ok ? 'Décocher' : 'Cocher'}
      style={{ width: 28, height: 28, flex: 'none', borderRadius: 99, display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 14,
        border: `2px solid ${ok ? couleur : 'var(--line-2, var(--line))'}`, background: ok ? couleur : 'transparent', color: '#03140d' }}>
      <motion.span key={String(ok)} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}>{ok ? '✓' : ''}</motion.span>
    </motion.button>
  )
}

/* =========================================================================== */
/** Ta to-do : tes tâches du jour, de la semaine, du mois et « un jour », reliées à tes objectifs */
export function MaTodo({ d, actions, compact }: { d: Donnees; actions: ActionsVie; compact?: boolean }) {
  const jour = aujourdhui()
  const liste = taches(d, jour)
  const toutes = cibles(d, jour)
  const cible = (l: Lien | null) => (l ? toutes.find((c) => c.cle === l.cle) : undefined)
  const [texte, setTexte] = useState('')
  const [horizon, setHorizon] = useState<Horizon>('jour')
  const [lien, setLien] = useState('')
  const [ouverte, setOuverte] = useState<Tache | null>(null)
  const [bonus, setBonus] = useState<string | null>(null)
  const [importer, setImporter] = useState(false)

  const visibles = liste.filter((t) => !t.fait || t.fait === jour)
  const groupes = (compact ? HORIZONS.slice(0, 1) : HORIZONS).map((h) => ({ ...h, l: visibles.filter((t) => t.horizon === h.id) }))
  const faitesSemaine = liste.filter((t) => t.fait && t.fait >= lundi(jour)).length
  const xpSemaine = xpTaches(d.vie_suivi.filter((s) => s.id.startsWith('t_') && s.valeur > 0 && s.jour >= lundi(jour) && s.jour <= jour))
  const payees = tachesPayeesRestantes(d, jour)

  const ajouter = async () => {
    if (!texte.trim()) return
    vibrer(10)
    const [cle, e] = lien ? lien.split('#') : []
    const c = toutes.find((x) => x.cle === cle)
    await actions.sauverObjectif(nouvelleTache(texte, horizon, jour, cle ? { cle, etape: e != null ? +e : null } : null, c?.o?.categorie ?? 'Perso'))
    setTexte('')
  }
  const cocher = async (t: Tache) => {
    const fait = !t.fait
    vibrer(fait ? [10, 30, 10] : 6)
    if (fait && payees > 0) { setBonus(t.o.id); setTimeout(() => setBonus(null), 900) }
    for (const s of cocherTache(t, jour, fait)) await actions.sauverSuivi(s)
    if (fait && !liste.some((x) => x.o.id !== t.o.id && x.horizon === 'jour' && !x.fait) && t.horizon === 'jour') actions.celebrer('To-do du jour terminée ✨')
  }

  if (compact && !groupes[0].l.length) return null
  return (
    <div className="card" style={{ padding: compact ? '6px 14px' : '10px 16px' }}>
      {!compact && (
        <>
          <form onSubmit={(e) => { e.preventDefault(); ajouter() }} style={{ display: 'flex', gap: 8 }}>
            <input className="field" style={{ padding: '11px 13px' }} placeholder="Ajouter une tâche…" value={texte} onChange={(e) => setTexte(e.target.value)} />
            <motion.button whileTap={{ scale: 0.9 }} type="submit" className="btn" style={{ width: 48, flex: 'none', padding: 0, fontSize: 22 }} disabled={!texte.trim()}>＋</motion.button>
          </form>
          <AnimatePresence>
            {texte.trim() && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
                <div className="chips" style={{ marginTop: 10, gap: 6 }}>
                  {HORIZONS.map((h) => <button key={h.id} type="button" className={`chip ${horizon === h.id ? 'on' : ''}`} style={{ padding: '6px 11px', fontSize: 12.5 }} onClick={() => setHorizon(h.id)}>{h.nom}</button>)}
                </div>
                <ChoixLien toutes={toutes} valeur={lien} changer={setLien} />
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
      {groupes.map((g) => g.l.length > 0 && (
        <div key={g.id} style={{ marginTop: compact ? 0 : 12 }}>
          {!compact && <div className="small muted" style={{ fontSize: 10.5, letterSpacing: '.14em', textTransform: 'uppercase', margin: '0 0 2px' }}>{g.nom} · {g.l.filter((t) => !t.fait).length}</div>}
          {g.l.map((t, i) => {
            const c = cible(t.lien)
            return (
              <div key={t.o.id} className="row" style={{ gap: 10, padding: '9px 0', borderTop: i || !compact ? '1px solid var(--line)' : 'none', position: 'relative' }}>
                <Case ok={!!t.fait} onClick={() => cocher(t)} />
                <button onClick={() => { vibrer(6); setOuverte(t) }} style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                  <span style={{ display: 'block', fontSize: 14.5, fontWeight: 500, textDecoration: t.fait ? 'line-through' : 'none', opacity: t.fait ? 0.55 : 1 }}>{t.o.titre}</span>
                  <span className="small muted" style={{ fontSize: 11.5 }}>
                    {t.retard && !t.fait && <span style={{ color: 'var(--red)' }}>en retard · </span>}
                    {c ? <>{c.emoji} {c.titre}{t.lien?.etape != null ? ` · étape ${t.lien.etape + 1}` : ''}</> : t.o.echeance && t.horizon !== 'jour' ? `d'ici le ${dateCourte(t.o.echeance)}` : g.id === 'unjour' ? 'quand tu veux' : ''}
                  </span>
                </button>
                <AnimatePresence>
                  {bonus === t.o.id && (
                    <motion.span initial={{ opacity: 1, y: 0 }} animate={{ opacity: 0, y: -24 }} exit={{ opacity: 0 }} transition={{ duration: 0.9 }}
                      style={{ position: 'absolute', right: 0, top: 0, fontSize: 12, fontWeight: 600, color: '#9888f0' }}>+{XP_VIE.tache} XP</motion.span>
                  )}
                </AnimatePresence>
              </div>
            )
          })}
        </div>
      ))}
      {!compact && !visibles.length && <p className="small muted" style={{ margin: '12px 0 4px' }}>Rien en attente. Ajoute ce que tu as en tête : chaque tâche cochée rapporte {XP_VIE.tache} XP ({PLAFOND_TACHES} par jour au maximum) et valide ta mission 📋 du jour.</p>}
      {!compact && faitesSemaine > 0 && <p className="small muted" style={{ margin: '10px 0 2px' }}>✓ {faitesSemaine} tâche{faitesSemaine > 1 ? 's' : ''} faite{faitesSemaine > 1 ? 's' : ''} cette semaine · +{xpSemaine} XP{payees === 0 ? ' · plafond du jour atteint' : ''}</p>}
      {!compact && <button className="small muted" style={{ marginTop: 10, padding: '4px 0' }} onClick={() => { vibrer(6); setImporter(true) }}>📥 Importer une liste (copiée depuis tes notes)</button>}
      <FicheTache t={ouverte} toutes={toutes} fermer={() => setOuverte(null)} actions={actions} />
      {!compact && <FicheImport ouverte={importer} fermer={() => setImporter(false)} actions={actions} />}
    </div>
  )
}

/** Coller une liste : l'app la range (tâches de la semaine, du mois… ou objectifs avec leurs étapes) */
function FicheImport({ ouverte, fermer, actions }: { ouverte: boolean; fermer: () => void; actions: ActionsVie }) {
  const jour = aujourdhui()
  const [texte, setTexte] = useState('')
  const [props, setProps] = useState<(Proposition & { garder: boolean })[] | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const nb = props?.filter((p) => p.garder).length ?? 0
  const QUAND: Record<string, string> = { jour: 'aujourd\'hui', semaine: 'cette semaine', mois: 'ce mois', unjour: 'un jour' }
  return (
    <Fiche ouverte={ouverte} fermer={fermer} titre="📥 Importer une liste" glisser={!props}>
      {!props ? (
        <div>
          <p className="small muted" style={{ marginTop: 0 }}>Colle ta liste telle quelle. Les titres « Court terme », « Moyen terme », « Long terme » sont compris, et une ligne qui finit par « : » regroupe les suivantes. Les projets reconnus (échecs, Python, site web…) deviennent des objectifs avec leurs étapes.</p>
          <textarea className="field" rows={10} value={texte} onChange={(e) => setTexte(e.target.value)} placeholder={'Court terme:\nmusique\nlivres à vendre\n\nMoyen terme:\napprendre python'} style={{ resize: 'vertical' }} />
          <button className="btn" style={{ marginTop: 12 }} disabled={!texte.trim()} onClick={() => { vibrer(8); setProps(analyserListe(texte, jour).map((p) => ({ ...p, garder: true }))) }}>Analyser</button>
        </div>
      ) : (
        <div>
          <p className="small muted" style={{ marginTop: 0 }}>Décoche ce que tu ne veux pas. Tu pourras tout modifier ensuite (horizon, lien à un objectif…).</p>
          {props.map((p, i) => (
            <button key={i} onClick={() => setProps(props.map((x, k) => (k === i ? { ...x, garder: !x.garder } : x)))}
              style={{ display: 'flex', gap: 10, alignItems: 'center', width: '100%', textAlign: 'left', padding: '9px 0', borderTop: '1px solid var(--line)', opacity: p.garder ? 1 : 0.4 }}>
              <span style={{ width: 22, height: 22, flex: 'none', borderRadius: 7, display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 700,
                border: `2px solid ${p.garder ? 'var(--green)' : 'var(--line)'}`, background: p.garder ? 'var(--green)' : 'transparent', color: '#03140d' }}>{p.garder ? '✓' : ''}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 14.5 }}>{p.emoji} {p.titre}</span>
                <span className="small muted" style={{ fontSize: 11.5 }}>
                  {p.type === 'tache' ? `Tâche · ${p.echeance ? `avant le ${dateCourte(p.echeance)}` : QUAND[p.horizon]}` : `🎯 Objectif ${p.type === 'moyen' ? 'à moyen' : 'à long'} terme · ${p.etapes?.length ?? 0} étapes`} · {p.categorie}
                </span>
              </span>
            </button>
          ))}
          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <button className="btn" style={{ flex: 2 }} disabled={!nb || envoi} onClick={async () => {
              setEnvoi(true)
              try { for (const p of props.filter((x) => x.garder)) await actions.sauverObjectif(creerDepuis(p, jour)) } finally { setEnvoi(false) }
              vibrer([10, 30, 10]); actions.celebrer(`${nb} élément${nb > 1 ? 's' : ''} ajouté${nb > 1 ? 's' : ''} à ta to-do et tes objectifs`)
              setProps(null); setTexte(''); fermer()
            }}>{envoi ? 'Ajout…' : `Ajouter (${nb})`}</button>
            <button className="btn ghost" style={{ flex: 1 }} onClick={() => setProps(null)}>Retour</button>
          </div>
        </div>
      )}
    </Fiche>
  )
}

/** Relier à un objectif (et à une étape précise si tu veux) */
function ChoixLien({ toutes, valeur, changer }: { toutes: Cible[]; valeur: string; changer: (v: string) => void }) {
  return (
    <select className="field" style={{ marginTop: 10, padding: '10px 12px', fontSize: 14 }} value={valeur} onChange={(e) => changer(e.target.value)}>
      <option value="">Sans objectif</option>
      {toutes.map((c) => (
        <optgroup key={c.cle} label={`${c.emoji} ${c.titre}${c.genere ? (c.type === 'moyen' ? ' (défi du mois)' : ' (quête)') : ''}`}>
          <option value={c.cle}>{c.emoji} {c.titre} (l'objectif)</option>
          {c.etapes.map((e, i) => <option key={i} value={`${c.cle}#${i}`}>Étape {i + 1} : {e}</option>)}
        </optgroup>
      ))}
    </select>
  )
}

function FicheTache({ t, toutes, fermer, actions }: { t: Tache | null; toutes: Cible[]; fermer: () => void; actions: ActionsVie }) {
  const jour = aujourdhui()
  const [titre, setTitre] = useState('')
  const [lien, setLien] = useState('')
  const [pour, setPour] = useState<string | null>(null)
  if (t && pour !== t.o.id) { setPour(t.o.id); setTitre(t.o.titre); setLien(t.lien ? lienTexte(t.lien) : '') }
  const maj = async (o: Partial<ObjectifVie>) => { if (t) { await actions.sauverObjectif({ ...t.o, ...o }); fermer() } }
  return (
    <Fiche ouverte={!!t} fermer={fermer} titre="📋 Tâche">
      {t && (
        <div>
          <input className="field" value={titre} onChange={(e) => setTitre(e.target.value)} />
          <div className="small muted" style={{ margin: '14px 0 6px' }}>Pour quand ?</div>
          <div className="chips" style={{ gap: 6 }}>
            {HORIZONS.map((h) => (
              <button key={h.id} className={`chip ${t.horizon === h.id ? 'on' : ''}`} onClick={() => { vibrer(6); maj({ titre: titre.trim() || t.o.titre, auto: lien || null, echeance: echeancePour(h.id, jour) }) }}>{h.nom}</button>
            ))}
          </div>
          <div className="small muted" style={{ margin: '14px 0 0' }}>Reliée à</div>
          <ChoixLien toutes={toutes} valeur={lien} changer={setLien} />
          <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
            <button className="btn" style={{ flex: 2 }} onClick={() => maj({ titre: titre.trim() || t.o.titre, auto: lien || null })}>Enregistrer</button>
            <button className="btn ghost" style={{ flex: 1, color: 'var(--red)' }} onClick={() => { vibrer(10); maj({ archive: 1 }) }}>Supprimer</button>
          </div>
          {t.fait && <p className="small muted" style={{ marginTop: 10 }}>✓ Faite le {dateCourte(t.fait)}</p>}
        </div>
      )}
    </Fiche>
  )
}

/* =========================================================================== */
/** Le bouton 📌 d'une étape : l'envoie dans ta to-do de la semaine (reliée à l'étape) */
export function EpinglerEtape({ d, cle, i, titre, categorie, actions }: { d: Donnees; cle: string; i: number; titre: string; categorie: string; actions: ActionsVie }) {
  const jour = aujourdhui()
  const deja = taches(d, jour).find((t) => t.lien?.cle === cle && t.lien.etape === i && !t.fait)
  if (deja) return <span className="small muted" style={{ fontSize: 11, flex: 'none' }}>📋 {deja.horizon === 'jour' ? 'aujourd\'hui' : 'en to-do'}</span>
  return (
    <motion.button whileTap={{ scale: 0.85 }} className="chip" style={{ padding: '4px 9px', fontSize: 12, flex: 'none' }}
      onClick={(e) => { e.stopPropagation(); vibrer(8); actions.sauverObjectif(nouvelleTache(titre, 'semaine', jour, { cle, etape: i }, categorie)) }}>📌 to-do</motion.button>
  )
}

/* =========================================================================== */
/** Tes propres objectifs (moyen ou long terme), avec leurs étapes et les tâches reliées */
export function MesObjectifs({ d, type, actions }: { d: Donnees; type: 'moyen' | 'long'; actions: ActionsVie }) {
  const jour = aujourdhui()
  const miens = cibles(d, jour).filter((c) => !c.genere && c.type === type)
  const [ajout, setAjout] = useState(false)
  return (
    <>
      {miens.map((c) => <CarteObjectif key={c.cle} d={d} c={c} actions={actions} />)}
      <motion.button whileTap={{ scale: 0.97 }} className="card" onClick={() => { vibrer(6); setAjout(true) }}
        style={{ width: '100%', textAlign: 'center', borderStyle: 'dashed', color: 'var(--muted)', padding: 14 }}>
        ＋ {type === 'moyen' ? 'Un objectif à moyen terme (1-2 mois)' : 'Un objectif à long terme (3-12 mois)'}
      </motion.button>
      <FicheNouvelObjectif d={d} type={type} ouverte={ajout} fermer={() => setAjout(false)} actions={actions} />
    </>
  )
}

function CarteObjectif({ d, c, actions }: { d: Donnees; c: Cible; actions: ActionsVie }) {
  const o = c.o!
  const jour = aujourdhui()
  const etapes = etapesDe(o).map((e) => e.titre)
  const faites = etapesFaitesPerso(d, o)
  const liees = taches(d, jour).filter((t) => t.lien?.cle === c.cle)
  const n = etapes.length ? faites.filter(Boolean).length : liees.filter((t) => t.fait).length
  const total = etapes.length || liees.length
  const coul = CATEGORIES[o.categorie] ?? '#7c828d'
  const x = xpObjectifPerso(o)
  const [menu, setMenu] = useState(false)
  const basculer = async (i: number) => {
    const ok = !faites[i]
    vibrer(ok ? [10, 30, 10] : 6)
    await actions.sauverSuivi(suivi(idEtape(cleObjectif(o), i), cleObjectif(o), jour, ok ? 1 : 0))
    if (ok && n + 1 === etapes.length) actions.celebrer(`Objectif atteint : ${o.titre} ! +${x.bonus([...faites, jour])} XP`)
  }
  const enCours = liees.filter((t) => !t.fait).length
  return (
    <div className="card" style={{ background: `linear-gradient(165deg, color-mix(in srgb, ${coul} 12%, var(--card)), var(--card) 60%)` }}>
      <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: etapes.length ? 10 : 0 }}>
        <Anneau valeur={total ? Math.round((n / total) * 100) : 0} couleur={coul} taille={70} titre="" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="small muted" style={{ letterSpacing: '.06em' }}>TON OBJECTIF</div>
          <div style={{ fontWeight: 600, fontSize: 17 }}>{o.emoji} {o.titre}</div>
          <div className="small muted">
            {etapes.length ? `${n}/${etapes.length} étapes · +${x.etape} XP / étape · +${x.fin} à la fin` : `${n}/${liees.length} tâches faites`}
            {o.echeance ? ` · ⏳ ${jusqua(o.echeance)} j` : ''}{enCours ? ` · 📋 ${enCours} en to-do` : ''}
          </div>
        </div>
        <button className="chip" style={{ padding: '6px 10px' }} onClick={() => setMenu(true)} aria-label="Options">⋯</button>
      </div>
      {etapes.map((e, i) => (
        <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '9px 0', borderTop: '1px solid var(--line)' }}>
          <button onClick={() => basculer(i)} style={{ display: 'flex', gap: 10, alignItems: 'center', flex: 1, minWidth: 0, textAlign: 'left' }}>
            <span style={{ width: 22, height: 22, flex: 'none', borderRadius: 7, display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 600,
              border: `2px solid ${faites[i] ? coul : 'var(--line)'}`, background: faites[i] ? coul : 'transparent', color: '#03140d' }}>{faites[i] ? '✓' : ''}</span>
            <span style={{ flex: 1, textDecoration: faites[i] ? 'line-through' : 'none', opacity: faites[i] ? 0.6 : 1, fontSize: 14.5 }}>{e}</span>
          </button>
          {faites[i] ? <span className="small muted">{dateCourte(faites[i]!)}</span> : <EpinglerEtape d={d} cle={c.cle} i={i} titre={e} categorie={o.categorie} actions={actions} />}
        </div>
      ))}
      <Fiche ouverte={menu} fermer={() => setMenu(false)} titre={`${o.emoji} ${o.titre}`}>
        <p className="small muted" style={{ marginTop: 0 }}>Créé le {dateCourte(o.cree_le.slice(0, 10))}{o.echeance ? ` · visé pour le ${dateCourte(o.echeance)}` : ''}.</p>
        <button className="btn ghost" style={{ color: 'var(--red)' }} onClick={() => { vibrer(10); actions.sauverObjectif({ ...o, archive: 1 }); setMenu(false) }}>Archiver cet objectif</button>
      </Fiche>
    </div>
  )
}

function FicheNouvelObjectif({ d, type, ouverte, fermer, actions }: { d: Donnees; type: 'moyen' | 'long'; ouverte: boolean; fermer: () => void; actions: ActionsVie }) {
  const jour = aujourdhui()
  const [onglet, setOnglet] = useState<'idees' | 'mien'>('idees')
  const [titre, setTitre] = useState('')
  const [emoji, setEmoji] = useState('🎯')
  const [categorie, setCategorie] = useState('Perso')
  const [etapes, setEtapes] = useState('')
  const creer = async (o: ObjectifVie) => { vibrer([10, 30, 10]); await actions.sauverObjectif(o); setTitre(''); setEtapes(''); fermer() }
  const radar = useMemo(() => (ouverte && type === 'moyen' ? objectifsRadar(d) : []), [ouverte, type, d])
  return (
    <Fiche ouverte={ouverte} fermer={fermer} titre={type === 'moyen' ? 'Objectif à moyen terme' : 'Objectif à long terme'}>
      <div className="seg" style={{ display: 'flex', marginBottom: 14 }}>
        {([['idees', '💡 Idées'], ['mien', '✍️ Le mien']] as const).map(([v, nom]) => (
          <button key={v} className={onglet === v ? 'on' : ''} style={{ flex: 1, padding: '8px 6px' }} onClick={() => { vibrer(6); setOnglet(v) }}>{nom}</button>
        ))}
      </div>
      {onglet === 'idees' ? (
        <div>
          <p className="small muted" style={{ marginTop: 0 }}>Des objectifs proposés par l'app (dont certains taillés pour ton profil). Adopte-en un : ses étapes arrivent prêtes, et tu peux les envoyer dans ta to-do.</p>
          {radar.length > 0 && <>
            <div className="small" style={{ fontWeight: 600, margin: '4px 0 2px', color: 'var(--accent)' }}>🕸️ Pour tes points faibles (ta fiche de personnage)</div>
            <div style={{ marginBottom: 10 }}><ObjectifsRadar liste={radar} adopter={creer} /></div>
            <div className="small" style={{ fontWeight: 600, margin: '4px 0 2px' }}>💡 Autres idées</div>
          </>}
          {idees(d, jour, type).map((p) => (
            <div key={p.id} className="row" style={{ padding: '10px 0', borderTop: '1px solid var(--line)', gap: 10 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>{p.emoji} {p.titre}</div>
                <div className="small muted" style={{ fontSize: 11.5 }}><span style={{ color: CATEGORIES[p.categorie] }}>●</span> {p.categorie} · {p.etapes.length} étapes : {p.etapes[0]}…</div>
              </div>
              <button className="chip on" style={{ flex: 'none' }} onClick={() => creer(nouvelObjectif(type, p.titre, p.emoji, p.categorie, p.etapes, echeanceType(type, jour)))}>Adopter</button>
            </div>
          ))}
        </div>
      ) : (
        <div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="field" style={{ width: 58, textAlign: 'center', flex: 'none' }} value={emoji} onChange={(e) => setEmoji(e.target.value)} aria-label="Emoji" />
            <input className="field" placeholder="Ton objectif (ex. courir un semi en mars)" value={titre} onChange={(e) => setTitre(e.target.value)} />
          </div>
          <div className="chips" style={{ marginTop: 10, gap: 6 }}>
            {Object.keys(CATEGORIES).map((c) => <button key={c} className={`chip ${categorie === c ? 'on' : ''}`} style={{ padding: '6px 11px', fontSize: 12.5 }} onClick={() => setCategorie(c)}>{c}</button>)}
          </div>
          <textarea className="field" rows={5} style={{ marginTop: 10, resize: 'vertical' }} placeholder={'Les étapes, une par ligne (facultatif)\nSans étapes, ce sont les tâches reliées qui le font avancer.'}
            value={etapes} onChange={(e) => setEtapes(e.target.value)} />
          <button className="btn" style={{ marginTop: 12 }} disabled={!titre.trim()}
            onClick={() => creer(nouvelObjectif(type, titre, emoji, categorie, etapes.split('\n'), echeanceType(type, jour)))}>Créer l'objectif</button>
        </div>
      )}
    </Fiche>
  )
}

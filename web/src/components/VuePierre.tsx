/** 💎 Profil › Pierre : ta pierre, son chemin, l'hexagone qui la taille, et le film de son évolution. */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { caracteristiques, FENETRE, objectifsRadar, type Carac, type IdCarac } from '../lib/caracteristiques'
import { aujourdhui, dateLongue, decaler } from '../lib/dates'
import { GRADES } from '../lib/grades'
import { ASTRES, entreDeux, etatPierre, evolution, paroles, type EtatPierre, type Instantane } from '../lib/pierre'
import type { Donnees, ObjectifVie } from '../lib/types'
import { faite, historiqueJours, missionsDuJour, statsVie } from '../lib/vie'
import { vibrer } from '../lib/vibrer'
import { AgeBiologique } from './AgeBiologique'
import { Glyphe, Monture, type NomGlyphe } from './Glyphe'
import { Hexagone } from './Hexagone'
import { ObjectifsRadar } from './ObjectifsRadar'
import { NomPierre, PetitePierre, PierreParlante } from './Pierre'
import { BarreAnimee } from './Recompenses'

/** Les huit grades, du caillou brut à l'éclipse. S'ouvre centré sur le tien. */
function Echelle({ stade }: { stade: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { const e = ref.current, ici = e?.children[stade] as HTMLElement | undefined; if (e && ici) e.scrollLeft = ici.offsetLeft - e.clientWidth / 2 + ici.clientWidth / 2 }, [stade])
  return (
    <div className="echelle" ref={ref} style={{ position: 'relative' }}>
      {GRADES.map((g, i) => (
        <div key={g.nom} className={i === stade ? 'ici' : ''} aria-current={i === stade || undefined} style={{ '--c': g.couleur } as CSSProperties}>
          <PetitePierre stade={i} taille={42} eteinte={i > stade} />
          <span>{g.nom}</span>
          <small>{i === stade ? 'Tu es ici' : `${g.min} points`}</small>
        </div>
      ))}
    </div>
  )
}

/** Une caractéristique : sa note, sa barre, son évolution sur un mois, et ce qu'elle mesure */
function LigneCarac({ c, avant, ouverte, basculer, delai }: { c: Carac; avant?: Carac; ouverte: boolean; basculer: () => void; delai: number }) {
  const ecart = avant ? c.valeur - avant.valeur : 0
  return (
    <button onClick={basculer} aria-expanded={ouverte} style={{ display: 'flex', gap: 13, alignItems: 'flex-start', width: '100%', textAlign: 'left', padding: '12px 0', borderTop: '1px solid var(--line)' }}>
      <Monture nom={c.id as NomGlyphe} couleur={c.couleur} taille={38} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="row" style={{ alignItems: 'baseline' }}>
          <span style={{ fontWeight: 500, fontSize: 15 }}>{c.nom}</span>
          <span>
            {ecart !== 0 && <span className="small" style={{ color: ecart > 0 ? 'var(--green)' : 'var(--red)', marginRight: 9 }}>{ecart > 0 ? '+' : '−'}{Math.abs(ecart)}</span>}
            <span style={{ fontSize: 19, fontWeight: 250 }}>{c.valeur}</span>
          </span>
        </span>
        <span className="small muted" style={{ display: 'block', margin: '1px 0 7px', fontSize: 12 }}>{c.detail}</span>
        <BarreAnimee part={c.valeur / 100} couleur={c.couleur} hauteur={4} delai={delai} />
        <AnimatePresence>
          {ouverte && (
            <motion.span initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ display: 'block', overflow: 'hidden' }}>
              <span className="small muted" style={{ display: 'block', marginTop: 8, lineHeight: 1.5 }}>{c.explication}</span>
            </motion.span>
          )}
        </AnimatePresence>
      </span>
    </button>
  )
}

/** Le film de ta pierre : l'hexagone semaine après semaine (calculé seulement quand tu le demandes) */
function Film({ d }: { d: Donnees }) {
  const [film, setFilm] = useState<Instantane[] | null>(null)
  const [x, setX] = useState(0)
  const [joue, setJoue] = useState(false)
  useEffect(() => {
    if (!joue || !film) return
    const fin = film.length - 1, debut = performance.now(), duree = Math.min(7000, 1200 + fin * 380)
    let image = 0
    const avancer = (ms: number) => {
      const k = Math.min(1, (ms - debut) / duree)
      setX(k * fin)
      if (k < 1) image = requestAnimationFrame(avancer); else setJoue(false)
    }
    image = requestAnimationFrame(avancer)
    return () => cancelAnimationFrame(image)
  }, [joue, film])
  const lancer = () => { vibrer(8); if (joue) { setJoue(false); return } if (!film) setFilm(evolution(d)); setJoue(true) }
  const vue = film && entreDeux(film, x), p = vue && etatPierre(vue.caracs)
  return (
    <div className="card">
      {vue && p && film && <>
        <div className="row" style={{ marginBottom: 6 }}>
          <span className="small muted">{dateLongue(vue.jour)} {vue.jour.slice(0, 4)}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: p.couleur }}><PetitePierre stade={p.stade} taille={24} />{p.nom} · {p.indice}</span>
        </div>
        <Hexagone actuel={vue.caracs} avant={film[0].caracs} anime={false} />
      </>}
      <div className="lecteur" style={{ marginTop: vue ? 10 : 0 }}>
        <button className="rond" onClick={lancer} aria-label={joue ? 'Mettre en pause' : 'Rejouer ton évolution'}><Glyphe nom={joue ? 'pause' : 'lecture'} taille={18} /></button>
        {film && film.length > 1
          ? <input type="range" min={0} max={film.length - 1} step={0.02} value={x} aria-label="Remonter le temps" data-sans-glisser onChange={(e) => { setJoue(false); setX(+e.target.value) }} />
          : <span className="small muted" style={{ lineHeight: 1.45 }}>{film ? "Une seule semaine de données pour l'instant : reviens bientôt." : "Rejoue ton hexagone, semaine après semaine, depuis tes premières données."}</span>}
      </div>
      {film && film.length > 1 && !joue && <p className="small muted" style={{ margin: '8px 0 0' }}>En pointillés : ta forme au tout début.</p>}
    </div>
  )
}

export function VuePierre({ d, adopter }: { d: Donnees; adopter?: (o: ObjectifVie) => Promise<void> }) {
  const [choisie, setChoisie] = useState<IdCarac | null>(null)
  const { actuel, avant } = useMemo(() => {
    const jours = historiqueJours(d)
    return { actuel: caracteristiques(d, aujourdhui(), jours), avant: caracteristiques(d, decaler(aujourdhui(), -FENETRE), jours) }
  }, [d])
  const p: EtatPierre = useMemo(() => etatPierre(actuel), [actuel]), pAvant = useMemo(() => etatPierre(avant), [avant])
  const propositions = useMemo(() => objectifsRadar(d, actuel), [d, actuel])
  const phrases = useMemo(() => {
    const jour = aujourdhui(), ms = missionsDuJour(jour, d)
    return paroles(p, { heure: new Date().getHours(), qcm: d.journal.some((j) => j.jour === jour), recup: d.recup.find((r) => r.jour === jour)?.score ?? null,
      faites: ms.filter((m) => faite(d, m, jour)).length, total: ms.length, serie: statsVie(d).serie })
  }, [d, p])
  const ecart = p.indice - pAvant.indice
  const basculer = (id: IdCarac) => { vibrer(6); setChoisie(choisie === id ? null : id) }
  return (
    <div>
      <div style={{ display: 'grid', justifyItems: 'center', marginTop: 4 }}><PierreParlante p={p} taille={236} eclat={0.9} phrases={phrases} /></div>
      <div style={{ marginTop: -18 }}><NomPierre p={p} taille={30} /></div>
      <p style={{ textAlign: 'center', margin: '10px auto 22px', maxWidth: 290, lineHeight: 1.5, color: '#c2c6ce', fontSize: 14.5 }}>{ASTRES[p.astre.id].phrase}</p>
      <Echelle stade={p.stade} />

      <div className="section-title">Ce qui la taille</div>
      <div className="card" style={{ paddingBottom: 6 }}>
        <p className="small muted" style={{ margin: '0 0 4px', lineHeight: 1.5 }}>
          Tes {FENETRE} derniers jours, notés sur 100.{ecart !== 0 && <> En un mois : <span className={ecart > 0 ? 'good' : 'bad'}>{ecart > 0 ? '+' : '−'}{Math.abs(ecart)} point{Math.abs(ecart) > 1 ? 's' : ''}</span>.</>} En pointillés, ta forme d'il y a {FENETRE} jours.
        </p>
        <Hexagone actuel={actuel} avant={avant} choisie={choisie} choisir={basculer} />
        <div style={{ marginTop: 6 }}>
          {actuel.map((c, i) => <LigneCarac key={c.id} c={c} avant={avant[i]} ouverte={choisie === c.id} delai={0.1 + i * 0.05} basculer={() => basculer(c.id)} />)}
        </div>
      </div>

      <div className="section-title">Ton âge biologique</div>
      <AgeBiologique d={d} />

      <div className="section-title">Son évolution</div>
      <Film d={d} />

      <div className="section-title">Pour la faire grandir</div>
      <div className="card">
        <p className="small muted" style={{ margin: '0 0 6px', lineHeight: 1.5 }}>Un objectif d'un mois pour chacune de tes caractéristiques les plus basses, calibré sur tes chiffres.</p>
        <ObjectifsRadar liste={propositions} adopter={adopter} />
      </div>
    </div>
  )
}

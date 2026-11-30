import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Anneau } from '../components/Anneau'
import { Fiche } from '../components/Fiche'
import { HabitudesDuJour } from '../components/Habitudes'
import { BarreAnimee, CarteNiveau, GrilleBadges, SalleTrophees } from '../components/Recompenses'
import { aujourdhui, dateCourte, decaler } from '../lib/dates'
import { badges, trophees } from '../lib/gamification'
import { dansCombien, moisAnnee } from '../lib/objectifs'
import type { Donnees, Etape, ObjectifVie, SuiviVie, TypeVie } from '../lib/types'
import { actifs, AUTO, CATEGORIES, compteSemaine, depuisModele, etapesDe, idSuivi, nouvelId, scoreJour, serie, SUGGESTIONS, TYPES } from '../lib/vie'
import { vibrer } from '../lib/vibrer'

const LETTRES = ['D', 'L', 'M', 'M', 'J', 'V', 'S']

function Confettis() {
  const couleurs = ['#16c784', '#f5c518', '#4ea1ff', '#a371f7', '#ff4d4f']
  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 70, overflow: 'hidden' }}>
      {Array.from({ length: 70 }, (_, i) => (
        <motion.div key={i} initial={{ x: '50vw', y: '40vh', scale: 0 }}
          animate={{ x: `${Math.random() * 100}vw`, y: `${Math.random() * 100 + 20}vh`, scale: 1, rotate: Math.random() * 720 }}
          transition={{ duration: 1.4 + Math.random(), ease: 'easeOut' }}
          style={{ position: 'absolute', width: 8, height: 12, borderRadius: 2, background: couleurs[i % couleurs.length] }} />
      ))}
    </div>
  )
}

/* ---------- Ajouter / modifier un objectif ---------- */
function Formulaire({ d, existant, type: typeDepart, sauver, fermer }: {
  d: Donnees; existant: ObjectifVie | null; type: TypeVie; sauver: (o: ObjectifVie) => Promise<void>; fermer: () => void
}) {
  const [type, setType] = useState<TypeVie>(existant?.type ?? typeDepart)
  const [titre, setTitre] = useState(existant?.titre ?? '')
  const [emoji, setEmoji] = useState(existant?.emoji ?? '⭐')
  const [categorie, setCategorie] = useState(existant?.categorie ?? 'Perso')
  const [cible, setCible] = useState(existant?.cible ?? 3)
  const [echeance, setEcheance] = useState(existant?.echeance ?? decaler(aujourdhui(), type === 'long' ? 365 : 90))
  const [etapesTxt, setEtapesTxt] = useState('')
  const deja = new Set(actifs(d).map((o) => o.titre))
  const suggestions = SUGGESTIONS.filter((s) => s.type === type && !deja.has(s.titre))
  const ordre = d.vie_objectifs.length

  const valider = async () => {
    if (!titre.trim()) return
    const etapes = existant ? existant.etapes : (type === 'moyen' || type === 'long')
      ? JSON.stringify(etapesTxt.split('\n').map((x) => x.trim()).filter(Boolean).map((t) => ({ id: nouvelId(), titre: t, fait: false, le: null })))
      : null
    await sauver({
      id: existant?.id ?? nouvelId(), type, titre: titre.trim(), emoji: emoji || '⭐', categorie,
      cible: type === 'hebdo' ? cible : null, auto: existant?.auto ?? null,
      echeance: type === 'moyen' || type === 'long' ? echeance : null, etapes,
      cree_le: existant?.cree_le ?? aujourdhui(), archive: 0, ordre: existant?.ordre ?? ordre,
    })
    fermer()
  }

  return (
    <div>
      {!existant && (
        <div className="seg" style={{ display: 'flex', marginBottom: 14 }}>
          {(Object.keys(TYPES) as TypeVie[]).map((t) => (
            <button key={t} className={type === t ? 'on' : ''} style={{ flex: 1, padding: '8px 4px' }} onClick={() => setType(t)}>{TYPES[t].emoji}</button>
          ))}
        </div>
      )}
      <strong>{TYPES[type].emoji} {TYPES[type].nom}</strong>

      {!existant && suggestions.length > 0 && <>
        <div className="small muted" style={{ margin: '12px 0 8px' }}>Suggestions (un toucher pour ajouter)</div>
        <div className="chips">
          {suggestions.map((s) => (
            <button key={s.titre} className="chip" onClick={async () => { vibrer(); await sauver(depuisModele(s, ordre)) }}>
              {s.emoji} {s.titre}{s.cible ? ` ×${s.cible}` : ''}{s.auto ? ' ⚡' : ''}
            </button>
          ))}
        </div>
        {type === 'habitude' && <div className="small muted" style={{ marginTop: 6 }}>⚡ = se valide tout seul avec la montre ou le QCM</div>}
        <div className="small muted" style={{ margin: '16px 0 8px' }}>Ou crée le tien</div>
      </>}

      <div className="row" style={{ marginTop: existant ? 12 : 0 }}>
        <input className="field" value={emoji} onChange={(e) => setEmoji(e.target.value)} style={{ width: 58, textAlign: 'center', fontSize: 20 }} maxLength={4} />
        <input className="field" placeholder="Titre" value={titre} onChange={(e) => setTitre(e.target.value)} />
      </div>
      <div className="chips" style={{ marginTop: 10 }}>
        {Object.keys(CATEGORIES).map((c) => (
          <button key={c} className={`chip ${categorie === c ? 'on' : ''}`} style={{ padding: '6px 11px', fontSize: 13 }} onClick={() => setCategorie(c)}>
            <span style={{ color: CATEGORIES[c] }}>●</span> {c}
          </button>
        ))}
      </div>
      {type === 'hebdo' && (
        <div className="row" style={{ marginTop: 14 }}>
          <span>Fois par semaine</span>
          <div className="stepper"><button onClick={() => setCible((x) => Math.max(1, x - 1))}>−</button><span className="n">{cible}</span><button onClick={() => setCible((x) => x + 1)}>+</button></div>
        </div>
      )}
      {(type === 'moyen' || type === 'long') && <>
        <div className="row" style={{ marginTop: 14 }}>
          <span>Échéance</span>
          <input className="field" type="date" value={echeance} min={aujourdhui()} onChange={(e) => setEcheance(e.target.value)} style={{ maxWidth: 170 }} />
        </div>
        {!existant && (
          <textarea className="field" rows={4} style={{ marginTop: 10, resize: 'vertical' }} placeholder={'Étapes (une par ligne)\nex. Faire le point\nOuvrir un compte\n…'}
            value={etapesTxt} onChange={(e) => setEtapesTxt(e.target.value)} />
        )}
      </>}
      {existant?.auto && <p className="small muted">⚡ Validation automatique : {AUTO[existant.auto]?.nom}</p>}
      <button className="btn" style={{ marginTop: 16 }} disabled={!titre.trim()} onClick={valider}>{existant ? 'Enregistrer' : 'Ajouter'}</button>
      {existant && (
        <button className="btn ghost" style={{ marginTop: 10, color: 'var(--red)' }}
          onClick={async () => { if (confirm(`Retirer « ${existant.titre} » ? Tes badges et trophées sont conservés.`)) { await sauver({ ...existant, archive: 1 }); fermer() } }}>
          Retirer cet objectif
        </button>
      )}
    </div>
  )
}

/* ---------- Un projet (moyen / long terme) ---------- */
function Projet({ o, sauver, modifier, celebrer }: { o: ObjectifVie; sauver: (o: ObjectifVie) => Promise<void>; modifier: () => void; celebrer: (t: string) => void }) {
  const [ouvert, setOuvert] = useState(false)
  const [nouvelle, setNouvelle] = useState('')
  const etapes = etapesDe(o)
  const faites = etapes.filter((e) => e.fait).length
  const part = etapes.length ? faites / etapes.length : 0
  const coul = CATEGORIES[o.categorie] ?? '#8b97a6'
  const enRetard = o.echeance && o.echeance < aujourdhui() && part < 1
  const ecrire = (liste: Etape[]) => sauver({ ...o, etapes: JSON.stringify(liste) })
  const basculer = async (e: Etape) => {
    const liste = etapes.map((x) => (x.id === e.id ? { ...x, fait: !x.fait, le: !x.fait ? aujourdhui() : null } : x))
    vibrer(e.fait ? 6 : [10, 30, 10])
    await ecrire(liste)
    if (!e.fait && liste.every((x) => x.fait)) celebrer(`Projet terminé : ${o.titre} ! +300 XP`)
  }
  return (
    <motion.div className="card" layout style={{ background: `linear-gradient(165deg, color-mix(in srgb, ${coul} 10%, var(--card)), var(--card) 60%)` }}>
      <div style={{ display: 'flex', gap: 14, alignItems: 'center' }} onClick={() => setOuvert((x) => !x)}>
        <Anneau valeur={Math.round(part * 100)} couleur={coul} taille={64} titre="" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 750 }}>{o.emoji} {o.titre}</div>
          <div className="small muted">{faites}/{etapes.length} étapes · <span style={{ color: coul }}>●</span> {o.categorie}</div>
          {o.echeance && <div className="small" style={{ color: enRetard ? 'var(--red)' : 'var(--muted)' }}>
            {part >= 1 ? '🏆 Terminé !' : enRetard ? `⏰ Échéance dépassée (${dateCourte(o.echeance)})` : `🎯 ${moisAnnee(o.echeance)} · dans ${dansCombien(o.echeance)}`}
          </div>}
        </div>
        <span className="muted">{ouvert ? '▴' : '▾'}</span>
      </div>
      <AnimatePresence>
        {ouvert && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
            <div style={{ marginTop: 12 }}>
              {etapes.map((e) => (
                <button key={e.id} onClick={() => basculer(e)} style={{ display: 'flex', gap: 10, alignItems: 'center', width: '100%', padding: '8px 0', textAlign: 'left', borderTop: '1px solid var(--line)' }}>
                  <span style={{ width: 22, height: 22, flex: 'none', borderRadius: 7, display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 800,
                    border: `2px solid ${e.fait ? coul : 'var(--line)'}`, background: e.fait ? coul : 'transparent', color: '#06130c' }}>{e.fait ? '✓' : ''}</span>
                  <span style={{ flex: 1, textDecoration: e.fait ? 'line-through' : 'none', opacity: e.fait ? 0.6 : 1 }}>{e.titre}</span>
                  {e.le && <span className="small muted">{dateCourte(e.le)}</span>}
                </button>
              ))}
              <div className="row" style={{ marginTop: 8 }}>
                <input className="field" placeholder="Nouvelle étape" value={nouvelle} onChange={(e) => setNouvelle(e.target.value)} />
                <button className="chip on" disabled={!nouvelle.trim()} onClick={async () => { await ecrire([...etapes, { id: nouvelId(), titre: nouvelle.trim(), fait: false, le: null }]); setNouvelle('') }}>＋</button>
              </div>
              <button className="small muted" style={{ marginTop: 10 }} onClick={modifier}>✏️ Modifier / retirer</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

/* =========================================================================== */
export function Vie({ d, sauverObjectif, sauverSuivi }: {
  d: Donnees; sauverObjectif: (o: ObjectifVie) => Promise<void>; sauverSuivi: (s: SuiviVie) => Promise<void>
}) {
  const jour = aujourdhui()
  const [form, setForm] = useState<{ type: TypeVie; existant: ObjectifVie | null } | null>(null)
  const [fete, setFete] = useState<string | null>(null)
  const celebrer = (t: string) => { setFete(t); vibrer([20, 60, 20, 60, 80]); setTimeout(() => setFete(null), 3000) }

  const habitudes = actifs(d, 'habitude')
  const hebdos = actifs(d, 'hebdo')
  const projets = [...actifs(d, 'moyen'), ...actifs(d, 'long')]
  const score = scoreJour(d, jour)
  const semaine = Array.from({ length: 7 }, (_, i) => decaler(jour, i - 6))
  const meilleureSerie = Math.max(0, ...habitudes.map((o) => serie(d, o)))
  const listeTrophees = useMemo(() => trophees(d).filter((x) => x.domaine === 'vie'), [d])
  const listeBadges = badges(d).filter((b) => b.domaine === 'vie')
  const vide = habitudes.length < 3

  const sauverEtFeter = async (s: SuiviVie) => {
    await sauverSuivi(s)
    // Journée parfaite ?
    const apres = { ...d, vie_suivi: [...d.vie_suivi.filter((x) => x.id !== s.id), s] }
    if (s.valeur > 0 && scoreJour(apres, jour) === 1 && habitudes.length >= 3) celebrer('Journée parfaite ! Toutes tes habitudes sont faites ✨')
  }
  const plusUn = async (o: ObjectifVie, delta: number) => {
    const id = idSuivi(o.id, jour)
    const actuel = d.vie_suivi.find((x) => x.id === id)?.valeur ?? 0
    if (actuel + delta < 0) return
    vibrer(delta > 0 ? [10, 30, 10] : 6)
    const avant = compteSemaine(d, o)
    await sauverSuivi({ id, objectif_id: o.id, jour, valeur: actuel + delta, note: null })
    if (delta > 0 && avant < (o.cible ?? 1) && avant + 1 >= (o.cible ?? 1)) celebrer(`Objectif de la semaine atteint : ${o.titre} ! +40 XP`)
  }

  return (
    <div>
      <AnimatePresence>{fete && <><Confettis /><motion.div className="toast" style={{ zIndex: 71 }} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>🎉 {fete}</motion.div></>}</AnimatePresence>
      <div className="row">
        <h1 className="page-title">Vie</h1>
        <button className="chip on" onClick={() => { vibrer(); setForm({ type: 'habitude', existant: null }) }}>＋ Objectif</button>
      </div>
      <div className="page-sub">Deviens un peu meilleur chaque jour</div>

      <CarteNiveau d={d} />

      {vide && (
        <motion.div className="card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} style={{ marginTop: 12, borderColor: '#2f5d47' }}>
          <strong>🌱 Commence petit {habitudes.length > 0 && <span className="muted small">· {habitudes.length}/3</span>}</strong>
          <p className="small muted" style={{ margin: '4px 0 12px' }}>Choisis 3 ou 4 habitudes pour démarrer. Celles avec ⚡ se valident toutes seules grâce à ta montre et au QCM.</p>
          <div className="chips">
            {SUGGESTIONS.filter((s) => s.type === 'habitude' && !habitudes.some((h) => h.titre === s.titre)).slice(0, 8).map((s, i) => (
              <button key={s.titre} className="chip" onClick={async () => { vibrer(); await sauverObjectif(depuisModele(s, d.vie_objectifs.length + i)) }}>{s.emoji} {s.titre}{s.auto ? ' ⚡' : ''}</button>
            ))}
          </div>
        </motion.div>
      )}

      {/* --- Score du jour --- */}
      {habitudes.length > 0 && <>
        <div className="section-title">Aujourd'hui</div>
        <div className="card" style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <Anneau valeur={score != null ? Math.round(score * 100) : null} couleur={score === 1 ? '#f5c518' : '#16c784'} taille={96} titre="JOURNÉE" />
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 750 }}>{score === 1 ? '✨ Journée parfaite !' : score != null && score >= 0.5 ? 'Belle lancée 💪' : 'C\'est parti !'}</div>
            <div className="small muted" style={{ marginBottom: 10 }}>{meilleureSerie > 0 ? `🔥 Meilleure série en cours : ${meilleureSerie} j` : 'Coche tes habitudes au fil de la journée'}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, alignItems: 'end', height: 44 }}>
              {semaine.map((j) => {
                const s = scoreJour(d, j)
                return (
                  <div key={j} style={{ textAlign: 'center' }}>
                    <motion.div initial={{ height: 0 }} animate={{ height: `${Math.max(3, (s ?? 0) * 30)}px` }} transition={{ duration: 0.6 }}
                      style={{ borderRadius: 4, background: s === 1 ? '#f5c518' : j === jour ? '#16c784' : '#16c78488' }} />
                    <div style={{ fontSize: 9.5, color: j === jour ? 'var(--text)' : 'var(--muted)', marginTop: 2 }}>{LETTRES[new Date(j + 'T12:00').getDay()]}</div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
        <div className="section-title">Habitudes du jour</div>
        <HabitudesDuJour d={d} sauver={sauverEtFeter} modifier={(o) => setForm({ type: o.type, existant: o })} />
      </>}

      {/* --- Objectifs de la semaine --- */}
      <div className="row" style={{ marginTop: 26, marginBottom: 10 }}>
        <span className="section-title" style={{ margin: '0 4px' }}>Cette semaine</span>
        <button className="chip" onClick={() => setForm({ type: 'hebdo', existant: null })}>＋</button>
      </div>
      {hebdos.length === 0 && <p className="small muted">Ajoute un objectif à atteindre plusieurs fois par semaine (voir des amis, cuisiner…).</p>}
      {hebdos.map((o) => {
        const n = compteSemaine(d, o), but = o.cible ?? 1, ok = n >= but
        return (
          <div key={o.id} className="card" style={{ padding: '12px 14px' }}>
            <div className="row">
              <button style={{ textAlign: 'left', minWidth: 0 }} onClick={() => setForm({ type: 'hebdo', existant: o })}>
                <div style={{ fontWeight: 650 }}>{ok ? '✅' : o.emoji} {o.titre}</div>
                <div className="small muted">{Math.min(n, 99)}/{but} cette semaine · <span style={{ color: CATEGORIES[o.categorie] }}>●</span> {o.categorie}</div>
              </button>
              <div className="stepper" style={{ gap: 8 }}>
                <button style={{ width: 34, height: 34 }} onClick={() => plusUn(o, -1)}>−</button>
                <motion.button whileTap={{ scale: 0.85 }} style={{ width: 44, height: 44, background: ok ? 'var(--green)' : 'var(--card-2)', color: ok ? '#06130c' : 'var(--text)', fontWeight: 800 }} onClick={() => plusUn(o, 1)}>+1</motion.button>
              </div>
            </div>
            <div style={{ marginTop: 10 }}><BarreAnimee part={n / but} couleur={ok ? '#16c784' : CATEGORIES[o.categorie] ?? '#4ea1ff'} hauteur={6} /></div>
          </div>
        )
      })}

      {/* --- Projets --- */}
      {(['moyen', 'long'] as const).map((t) => {
        const liste = projets.filter((o) => o.type === t).sort((a, b) => (a.echeance ?? '').localeCompare(b.echeance ?? ''))
        return (
          <div key={t}>
            <div className="row" style={{ marginTop: 26, marginBottom: 10 }}>
              <span className="section-title" style={{ margin: '0 4px' }}>{TYPES[t].emoji} {t === 'moyen' ? 'Moyen terme' : 'Long terme'}</span>
              <button className="chip" onClick={() => setForm({ type: t, existant: null })}>＋</button>
            </div>
            {liste.length === 0 && <p className="small muted">{t === 'moyen' ? 'Un projet sur quelques mois, découpé en étapes.' : 'Un grand rêve sur 6 mois ou plus : découpe-le en étapes concrètes.'}</p>}
            {liste.map((o) => <Projet key={o.id} o={o} sauver={sauverObjectif} modifier={() => setForm({ type: t, existant: o })} celebrer={celebrer} />)}
          </div>
        )
      })}

      {/* --- Récompenses vie --- */}
      <div className="section-title">Salle des trophées · vie</div>
      <SalleTrophees liste={listeTrophees} />
      <div className="section-title">Badges · {listeBadges.filter((b) => b.ok).length}/{listeBadges.length}</div>
      <GrilleBadges liste={listeBadges} />

      <Fiche ouverte={!!form} fermer={() => setForm(null)} titre={form?.existant ? 'Modifier' : 'Nouvel objectif'}>
        {form && <Formulaire key={form.existant?.id ?? form.type} d={d} existant={form.existant} type={form.type} sauver={sauverObjectif} fermer={() => setForm(null)} />}
      </Fiche>
    </div>
  )
}


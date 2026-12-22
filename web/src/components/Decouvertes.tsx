import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { decouvertes, phrase, tendances, type Confiance, type Decouverte } from '../lib/correlations'
import type { Donnees } from '../lib/types'
import { vibrer } from '../lib/vibrer'
import { Glyphe, Monture } from './Glyphe'

const COULEUR_CONFIANCE: Record<Confiance, string> = { forte: '#3ddc97', probable: '#e6c178', 'à confirmer': '#7c828d' }

function Comparaison({ avec, sans, couleurAvec, max }: { avec: number; sans: number; couleurAvec: string; max: number }) {
  return (
    <div style={{ display: 'grid', gap: 3, marginTop: 6 }}>
      {[['avec', avec, couleurAvec], ['sans', sans, '#5d636d']].map(([n, v, c]) => (
        <div key={n as string} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 30, fontSize: 10.5, color: 'var(--muted)' }}>{n}</span>
          <div style={{ flex: 1, height: 6, borderRadius: 9, background: 'var(--card-2)', overflow: 'hidden' }}>
            <motion.div initial={{ width: 0 }} animate={{ width: `${Math.max(4, ((v as number) / max) * 100)}%` }} transition={{ duration: 0.8 }}
              style={{ height: '100%', borderRadius: 9, background: c as string }} />
          </div>
        </div>
      ))}
    </div>
  )
}

function Carte({ dec, i }: { dec: Decouverte; i: number }) {
  const [ouvert, setOuvert] = useState(i === 0)
  const principal = dec.effets[0]
  const coul = principal.bon ? '#3ddc97' : '#f0697a'
  return (
    <motion.div className="card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 6) * 0.05 }}
      style={{ borderColor: 'var(--line)' }}>
      <button style={{ display: 'flex', gap: 12, width: '100%', textAlign: 'left', alignItems: 'flex-start' }} onClick={() => { vibrer(); setOuvert((x) => !x) }}>
        <Monture couleur={coul} taille={42}>{dec.facteur.emoji}</Monture>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontWeight: 500, lineHeight: 1.4 }}>{dec.facteur.avec}, <span style={{ color: coul }}>{phrase(principal)}</span>.</span>
          <span className="small muted">
            <span style={{ color: COULEUR_CONFIANCE[principal.confiance] }}>● {principal.confiance}</span> · {dec.nAvec} jours avec, {dec.nSans} {dec.facteur.sans === 'sans' ? 'sans' : `(${dec.facteur.sans})`}
          </span>
        </span>
        <motion.span className="muted" animate={{ rotate: ouvert ? 90 : 0 }}><Glyphe nom="chevron" taille={16} /></motion.span>
      </button>
      <AnimatePresence>
        {ouvert && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
            {dec.effets.map((e) => {
              const max = Math.max(e.avec, e.sans) * 1.05
              const c = e.bon ? '#3ddc97' : '#f0697a'
              const fmt = (v: number) => e.resultat.unite === 'min' ? `${Math.floor(v / 60)}h${String(Math.round(v % 60)).padStart(2, '0')}` : `${v.toFixed(e.resultat.decimales).replace('.', ',')} ${e.resultat.unite}`
              return (
                <div key={e.resultat.id} style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
                  <div className="row small">
                    <span style={{ fontWeight: 600 }}>{e.resultat.nom.replace(/^(ta|ton) /, '').replace(/^./, (x) => x.toUpperCase())}</span>
                    <span><span style={{ color: c, fontWeight: 600 }}>{fmt(e.avec)}</span> <span className="muted">vs {fmt(e.sans)}</span></span>
                  </div>
                  <Comparaison avec={e.avec} sans={e.sans} couleurAvec={c} max={max} />
                  <div style={{ fontSize: 10.5, color: COULEUR_CONFIANCE[e.confiance], marginTop: 3 }}>● {e.confiance}</div>
                </div>
              )
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

/** Section complète « Ce qui marche pour toi » */
export function Decouvertes({ d }: { d: Donnees }) {
  const { liste, enAttente } = useMemo(() => decouvertes(d), [d])
  const tend = useMemo(() => tendances(d), [d])
  const [voirAttente, setVoirAttente] = useState(false)
  return (
    <div>
      <p className="small muted" style={{ margin: '0 4px 10px' }}>
        L'app compare tes jours « avec » et « sans » chaque habitude. Plus tu remplis le QCM, plus les découvertes sont nombreuses et fiables.
      </p>
      {liste.length === 0 && tend.length === 0 && (
        <div className="card small muted">Pas encore de découverte nette. Il faut au moins 3 jours « avec » et 3 « sans » pour chaque habitude.</div>
      )}
      {liste.map((dec, i) => <Carte key={dec.facteur.id} dec={dec} i={i} />)}

      {tend.length > 0 && <>
        <div className="section-title">En chiffres</div>
        <div className="card">
          {tend.map((t, i) => (
            <div key={t.id} style={{ display: 'flex', gap: 10, padding: '8px 0', borderTop: i ? '1px solid var(--line)' : 'none' }}>
              <Monture couleur={t.id.startsWith('effort') ? '#5aa9f0' : t.bon ? '#3ddc97' : '#f0697a'} taille={36}>{t.emoji}</Monture>
              <span style={{ flex: 1 }}>
                <span style={{ fontWeight: 600, color: t.id.startsWith('effort') ? 'var(--text)' : t.bon ? '#3ddc97' : '#f0697a' }}>{t.texte}</span><br />
                <span className="small muted">corrélation {Math.abs(t.r) >= 0.5 ? 'forte' : 'modérée'} (r = {t.r.toFixed(2).replace('.', ',')}) · {t.n} jours</span>
              </span>
            </div>
          ))}
        </div>
      </>}

      {enAttente.length > 0 && (
        <button className="small muted" style={{ margin: '12px 4px 0' }} onClick={() => setVoirAttente((x) => !x)}>
          {enAttente.length} habitude{enAttente.length > 1 ? 's' : ''} en attente de données
        </button>
      )}
      {voirAttente && (
        <div className="card" style={{ marginTop: 8 }}>
          {enAttente.map((a) => (
            <div key={a.facteur.id} className="row small" style={{ padding: '5px 0' }}>
              <span>{a.facteur.emoji} {a.facteur.avec.replace(/^(Après une?|Après des|Quand tu|Le lendemain d'une?) ?/i, '')}</span>
              <span className="muted">{a.nAvec}/3 avec · {a.nSans}/3 sans</span>
            </div>
          ))}
        </div>
      )}
      <p className="small muted" style={{ margin: '10px 4px 0' }}>Ce sont des corrélations sur tes propres données, pas des preuves médicales.</p>
    </div>
  )
}

/** Une découverte mise en avant (change chaque jour) */
export function DecouverteDuJour({ d, voir }: { d: Donnees; voir: () => void }) {
  const { liste } = useMemo(() => decouvertes(d), [d])
  const fiables = liste.filter((x) => x.effets[0].confiance !== 'à confirmer')
  const choix = fiables.length ? fiables : liste
  if (!choix.length) return null
  const dec = choix[Math.round(Date.now() / 86400000) % choix.length]
  const e = dec.effets[0]
  return (
    <motion.button className="advice" onClick={voir} initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      style={{ width: '100%', textAlign: 'left', background: 'linear-gradient(150deg, #5aa9f012, transparent 70%), var(--card)', borderColor: '#5aa9f030', marginTop: 8 }}>
      <Glyphe nom="loupe" couleur="var(--blue)" taille={20} />
      <span><strong>Découverte :</strong> {dec.facteur.avec.toLowerCase()}, {phrase(e)}. <span className="muted small">Voir tout ›</span></span>
    </motion.button>
  )
}

import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Graphique } from '../components/Graphiques'
import { Metrique } from '../components/Metrique'
import { aujourdhui, dateCourte, decaler, duree, lundi, nb } from '../lib/dates'
import type { Donnees } from '../lib/types'

const BESOIN_SOMMEIL_MIN = 8 * 60   // ton besoin de sommeil par nuit (à ajuster)

const moyenne = (l: (number | null | undefined)[]) => {
  const v = l.filter((x): x is number => x != null && !Number.isNaN(x))
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
}
const ecart = (a: number | null, b: number | null, suffixe = '') => {
  if (a == null || b == null) return null
  const e = Math.round(a - b)
  return `${e > 0 ? '+' : ''}${e === 0 ? '=' : e}${e === 0 ? '' : suffixe} vs sem. préc.`
}

export function Bilan({ d }: { d: Donnees }) {
  const lundiActuel = lundi(aujourdhui())
  const [decalage, setDecalage] = useState(0)        // 0 = cette semaine, 1 = la précédente...
  const [periode, setPeriode] = useState(30)
  const d1 = decaler(lundiActuel, -7 * decalage), d2 = decaler(d1, 7), p1 = decaler(d1, -7)
  const dans = <T extends { jour: string }>(l: T[], a: string, b: string) => l.filter((x) => x.jour >= a && x.jour < b)

  const rec = dans(d.recup, d1, d2), recP = dans(d.recup, p1, d1)
  const nuits = dans(d.sommeil, d1, d2), nuitsP = dans(d.sommeil, p1, d1)
  const eff = dans(d.effort, d1, d2), effP = dans(d.effort, p1, d1)
  const acts = dans(d.activites, d1, d2).filter((a) => a.type !== 'meditation')
  const qcm = dans(d.journal, d1, d2)

  const dette = nuits.reduce((t, n) => t + Math.max(0, BESOIN_SOMMEIL_MIN - (n.duree_totale_min ?? BESOIN_SOMMEIL_MIN)), 0)
  // Heure du coucher en minutes depuis 18h (pour que 23h30 et 0h30 soient proches)
  const couchers = nuits.map((n) => n.coucher).filter(Boolean).map((h) => ((+h!.slice(11, 13) - 18 + 24) % 24) * 60 + +h!.slice(14, 16))
  const coucherMoy = moyenne(couchers)
  const variation = coucherMoy != null && couchers.length >= 3
    ? Math.sqrt(couchers.reduce((t, c) => t + (c - coucherMoy) ** 2, 0) / couchers.length) : null
  const heureCoucher = coucherMoy != null ? `${Math.floor((coucherMoy / 60 + 18) % 24)}h${String(Math.round(coucherMoy % 60)).padStart(2, '0')}` : '–'
  const charge = eff.reduce((t, e) => t + e.points_total, 0), chargeP = effP.reduce((t, e) => t + e.points_total, 0)

  const records = Object.entries(
    dans(d.progression, d1, d2).reduce<Record<string, number>>((a, p) => ((a[p.exercice] = Math.max(a[p.exercice] ?? 0, p.valeur)), a), {}),
  ).map(([ex, v]) => {
    const avant = d.progression.filter((p) => p.exercice === ex && p.jour < d1)
    const ancien = avant.length ? Math.max(...avant.map((p) => p.valeur)) : null
    return { ex, v, ancien, unite: d.progression.find((p) => p.exercice === ex)!.unite }
  })

  const habitudes = ([['alcool_verres', '🍸 alcool'], ['nuit_blanche', '🌃 nuit blanche'], ['ecran_tard', '📱 écrans'],
    ['repas_tard', '🍔 repas tard'], ['cafeine_tard', '☕ café tard'], ['malade', '🤒 malade']] as const)
    .map(([c, n]) => [n, qcm.filter((q) => (q[c] ?? 0) > 0).length] as const).filter(([, k]) => k > 0)

  // Effet des habitudes sur tout l'historique (au moins 3 jours avec et 3 sans)
  const effets = ([['alcool_verres', 'Après une soirée avec alcool'], ['nuit_blanche', 'Après une nuit blanche'],
    ['ecran_tard', 'Après des écrans au lit'], ['repas_tard', 'Après un repas tard'], ['cafeine_tard', 'Après un café après 16h']] as const)
    .map(([c, n]) => {
      const lignes = d.journal.map((q) => ({ q, r: d.recup.find((r) => r.jour === q.jour) })).filter((x) => x.r)
      const oui = lignes.filter((x) => (x.q[c] ?? 0) > 0), non = lignes.filter((x) => !(x.q[c] ?? 0))
      if (oui.length < 3 || non.length < 3) return null
      return { n, fois: oui.length,
        vfc: moyenne(oui.map((x) => x.r!.vfc_ms))! - moyenne(non.map((x) => x.r!.vfc_ms))!,
        rec: moyenne(oui.map((x) => x.r!.score))! - moyenne(non.map((x) => x.r!.score))! }
    }).filter(Boolean)

  const depuis = decaler(aujourdhui(), -periode)
  const tendance = dans(d.recup, depuis, '9999')
  const parJour = (jour: string) => ({ ...d.corps.find((c) => c.jour === jour), ...d.sommeil.find((s) => s.jour === jour) })
  const sommeilH = dans(d.sommeil, depuis, '9999').map((s) => ({
    jour: s.jour, Profond: (s.profond_min ?? 0) / 60, Paradoxal: (s.paradoxal_min ?? 0) / 60, Léger: (s.leger_min ?? 0) / 60, Éveillé: (s.eveille_min ?? 0) / 60,
  }))

  return (
    <div>
      <h1 className="page-title">Bilan</h1>
      <div className="row" style={{ margin: '6px 0 4px' }}>
        <button className="chip" onClick={() => setDecalage((x) => Math.min(x + 1, 12))}>‹</button>
        <AnimatePresence mode="wait">
          <motion.strong key={decalage} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
            {decalage === 0 ? 'Cette semaine' : `Du ${dateCourte(d1)} au ${dateCourte(decaler(d1, 6))}`}
          </motion.strong>
        </AnimatePresence>
        <button className="chip" disabled={decalage === 0} style={{ opacity: decalage === 0 ? 0.3 : 1 }} onClick={() => setDecalage((x) => Math.max(x - 1, 0))}>›</button>
      </div>

      <motion.div key={decalage} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <div className="section-title">Récupération</div>
        <div className="grid3">
          <Metrique label="Récup." valeur={nb(moyenne(rec.map((r) => r.score)))} unite="%" delta={ecart(moyenne(rec.map((r) => r.score)), moyenne(recP.map((r) => r.score)))} />
          <Metrique i={1} label="VFC" valeur={nb(moyenne(rec.map((r) => r.vfc_ms)))} unite="ms" delta={ecart(moyenne(rec.map((r) => r.vfc_ms)), moyenne(recP.map((r) => r.vfc_ms)))} />
          <Metrique i={2} label="FC repos" valeur={nb(moyenne(rec.map((r) => r.fc_repos_bpm)))} unite="bpm" delta={ecart(moyenne(rec.map((r) => r.fc_repos_bpm)), moyenne(recP.map((r) => r.fc_repos_bpm)))} />
        </div>

        <div className="section-title">Sommeil</div>
        <div className="grid3">
          <Metrique label="Par nuit" valeur={duree(moyenne(nuits.map((n) => n.duree_totale_min)))}
            delta={ecart(moyenne(nuits.map((n) => n.duree_totale_min)), moyenne(nuitsP.map((n) => n.duree_totale_min)), ' min')} />
          <Metrique i={1} label="Dette" valeur={duree(dette)} delta="vs 8 h / nuit" sens={dette > 300 ? 'mal' : null} />
          <Metrique i={2} label="Coucher moyen" valeur={heureCoucher} delta={variation != null ? `± ${Math.round(variation)} min` : null}
            sens={variation == null ? null : variation <= 30 ? 'bien' : 'mal'} />
        </div>

        <div className="section-title">Entraînement</div>
        <div className="grid3">
          <Metrique label="Séances" valeur={acts.length} delta={acts.length ? `${nb(acts.reduce((t, a) => t + (a.duree_min ?? 0), 0) / 60, 1)} h` : null} />
          <Metrique i={1} label="Charge" valeur={nb(charge)} delta={chargeP ? ecart(charge, chargeP) : null} />
          <Metrique i={2} label="Effort max" valeur={nb(Math.max(0, ...eff.map((e) => e.score)), 1)} unite="/21" />
        </div>

        {records.length > 0 && <>
          <div className="section-title">Progrès de la semaine</div>
          <div className="card">
            {records.map((r) => (
              <div key={r.ex} className="row" style={{ padding: '6px 0' }}>
                <span>{r.ex}</span>
                <span><strong>{r.v} {r.unite}</strong> {r.ancien == null ? '' : r.v > r.ancien ? '🏆' : <span className="small muted">(record {r.ancien})</span>}</span>
              </div>
            ))}
          </div>
        </>}

        {qcm.length > 0 && <>
          <div className="section-title">Habitudes</div>
          <div className="card">
            <div className="small muted" style={{ marginBottom: habitudes.length ? 10 : 0 }}>QCM rempli {qcm.length}/7 jours</div>
            <div className="chips">{habitudes.map(([n, k]) => <span key={n} className="badge">{n} · {k} j</span>)}</div>
          </div>
        </>}
      </motion.div>

      <div className="section-title">Ce que tes habitudes changent</div>
      <div className="card">
        {effets.length === 0
          ? <span className="small muted">Il faut au moins 3 jours « avec » et 3 « sans » pour chaque habitude. Continue le QCM : les résultats arrivent d'ici quelques semaines.</span>
          : effets.map((e) => (
            <div key={e!.n} style={{ padding: '6px 0' }}>
              <strong>{e!.n}</strong> <span className="small muted">({e!.fois} fois)</span><br />
              <span className={e!.vfc < 0 ? 'bad' : 'good'}>VFC {e!.vfc >= 0 ? '+' : ''}{nb(e!.vfc)} ms</span> ·{' '}
              <span className={e!.rec < 0 ? 'bad' : 'good'}>récup. {e!.rec >= 0 ? '+' : ''}{nb(e!.rec)} pts</span>
            </div>
          ))}
      </div>

      <div className="row" style={{ marginTop: 26, marginBottom: 10 }}>
        <span className="section-title" style={{ margin: '0 4px' }}>Tendances</span>
        <div className="seg">{[30, 60, 90].map((p) => <button key={p} className={periode === p ? 'on' : ''} onClick={() => setPeriode(p)}>{p} j</button>)}</div>
      </div>
      <Graphique titre="Récupération (%)" type="barres" domaine={[0, 100]} donnees={tendance}
        series={[{ cle: 'score', nom: 'Récupération', couleur: '#16c784' }]} />
      <Graphique titre="VFC (ms)" donnees={tendance} series={[
        { cle: 'vfc_ms', nom: 'VFC', couleur: '#16c784' }, { cle: 'vfc_reference_ms', nom: 'Habitude', couleur: '#8b97a6', pointille: true }]} />
      <Graphique titre="FC au repos (bpm)" donnees={tendance} series={[
        { cle: 'fc_repos_bpm', nom: 'FC repos', couleur: '#ff4d4f' }, { cle: 'fc_reference_bpm', nom: 'Habitude', couleur: '#8b97a6', pointille: true }]} />
      <Graphique titre="Effort du jour (/21)" type="barres" domaine={[0, 21]} donnees={dans(d.effort, depuis, '9999')}
        series={[{ cle: 'score', nom: 'Effort', couleur: '#4ea1ff' }]} />
      <Graphique titre="Sommeil (heures)" type="barres" hauteur={190} donnees={sommeilH} series={[
        { cle: 'Profond', nom: 'Profond', couleur: '#3b5bdb', pile: true }, { cle: 'Paradoxal', nom: 'Paradoxal', couleur: '#a371f7', pile: true },
        { cle: 'Léger', nom: 'Léger', couleur: '#74c0fc', pile: true }, { cle: 'Éveillé', nom: 'Éveillé', couleur: '#ff8787', pile: true }]} />
      <Graphique titre="Body Battery au réveil" type="aire" domaine={[0, 100]} donnees={dans(d.corps, depuis, '9999')}
        series={[{ cle: 'bb_reveil', nom: 'Body Battery', couleur: '#16c784' }]} />
      <Graphique titre="Respiration la nuit (/min)" donnees={dans(d.corps, depuis, '9999').map((c) => parJour(c.jour))}
        series={[{ cle: 'respiration_nuit', nom: 'Respiration', couleur: '#74c0fc' }]} />
    </div>
  )
}

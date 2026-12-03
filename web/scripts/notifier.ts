/**
 * Garmin Coach - le robot des notifications (lancé par GitHub, voir .github/workflows/notifications.yml).
 * Il lit tes données dans la base, décide s'il faut te prévenir, et envoie la notification à ton téléphone.
 *
 *  ☀️ matin    (7h30-11h30) : récup du jour + rappel du QCM, si pas encore rempli
 *  🥪 midi     (12h15-14h)  : point sur les missions du jour
 *  🏋️ séance   (45 min avant l'horaire prévu) : si la séance n'est pas encore faite
 *  🎯 missions (20h30-23h)  : missions du jour pas encore faites
 *  🛏️ coucher  (45 min avant l'heure conseillée)
 *  📆 semaine  (dimanche 17h30-23h) : missions de la semaine pas terminées
 *  🚨 surcharge (8h-11h30) : charge en hausse + VFC/FC qui décrochent (au plus 1 fois tous les 3 jours)
 *  🎬 wrapped  (dimanche 19h-23h) : ta semaine résumée, à ouvrir dans l'app
 *  ⚠️ panne    (7h30-23h) : aucune synchro réussie depuis 12 h (1 fois par jour)
 * Chaque rappel n'est envoyé qu'une fois (mémorisé dans le tableau privé notif_envois).
 *
 * ⚠️ Le journal GitHub est public : on n'y écrit que des compteurs, jamais le contenu des messages.
 */
import postgres from 'postgres'
import webpush from 'web-push'
import { aujourdhui, decaler, duree, lundi } from '../src/lib/dates'
import { besoinCetteNuit, effortMaintenant } from '../src/lib/direct'
import { surcharge } from '../src/lib/conseils'
import { analyseDuJour } from '../src/lib/jour'
import { wrapped } from '../src/lib/wrapped'
import { ENDORMISSEMENT_MIN } from '../src/lib/reglages'
import type { Donnees } from '../src/lib/types'
import { HORAIRES, PLANNING, SEANCES } from '../src/lib/programme'
import { compteHebdo, faite, missionsDeLaSemaine, missionsDuJour, XP_VIE } from '../src/lib/vie'

const brut = process.env.GARMIN_COACH_DB_URL ?? ''
const url = brut.match(/postgres(?:ql)?(?:\+\w+)?:\/\/[^\s"']+/)?.[0]?.replace(/^postgresql\+\w+:/, 'postgresql:')
if (!url) { console.log('::error::Adresse de la base manquante'); process.exit(1) }
const test = process.env.NOTIF_TEST === 'true'
// Sur le PC uniquement : affiche les messages au lieu de les envoyer (NOTIF_SIMULATION=1, NOTIF_HEURE=21:00)
const simulation = !!process.env.NOTIF_SIMULATION && !process.env.GITHUB_ACTIONS

// Les entiers 64 bits (créés par pandas) reviennent en texte par défaut : on les convertit en nombres
const sql = postgres(url, { ssl: 'require', max: 1, types: { bigint: { to: 20, from: [20], serialize: (x: number) => String(x), parse: (x: string) => Number(x) } } })

const lire = async (table: string): Promise<any[]> => {
  try { return await sql.unsafe(`SELECT * FROM ${table}`) } catch { return [] }
}
const coffre = async (nom: string) => {
  const [l] = await sql`SELECT contenu FROM coffre WHERE nom = ${nom}`
  return l ? Buffer.from(l.contenu).toString() : null
}
const minutes = (h: string | null | undefined) => (h ? +h.slice(11, 13) * 60 + +h.slice(14, 16) : null)
const hhmm = (m: number) => { const x = ((Math.round(m / 5) * 5) % 1440 + 1440) % 1440; return `${Math.floor(x / 60)}h${String(x % 60).padStart(2, '0')}` }

async function principal() {
  const [prive, publique] = [await coffre('vapid_prive'), await coffre('vapid_public')]
  if (!prive || !publique) { console.log('::error::Clés de notification absentes du coffre'); process.exit(1) }
  webpush.setVapidDetails('https://garmin-coach-sigma.vercel.app', publique, prive)

  const abonnes = simulation ? [{ id: 'simulation', prefs: { actif: true } }] as any[]
    : (await lire('notif_abonnements')).map((a) => ({ ...a, prefs: JSON.parse(a.preferences || '{}') })).filter((a) => a.prefs.actif)
  if (!abonnes.length) { console.log('::notice::Aucun téléphone abonné'); return }

  const d: Donnees = {
    recup: await lire('recuperation'), effort: await lire('effort'), sommeil: await lire('sommeil'), corps: await lire('corps'),
    journal: await lire('journal'), progression: await lire('progression'), activites: await lire('activites'), seances: await lire('seances'),
    vie_objectifs: [], vie_suivi: await lire('vie_suivi'), energie: await lire('energie'), chargeLe: new Date().toISOString(),
  }
  const maintenant = new Date()
  if (simulation && process.env.NOTIF_HEURE) { const [h, m] = process.env.NOTIF_HEURE.split(':'); maintenant.setHours(+h, +m) }
  const hm = maintenant.getHours() * 60 + maintenant.getMinutes(), jour = aujourdhui()
  const dejaEnvoye = async (cle: string) => !simulation && (await sql`SELECT 1 FROM notif_envois WHERE cle = ${cle}`).length > 0
  const messages: { cle: string; type: string; titre: string; texte: string; onglet: string }[] = []

  // Plusieurs versions de chaque message, qui tournent (même version toute la journée)
  const varier = <T,>(liste: T[], sel: string) => liste[(Math.round(maintenant.getTime() / 86400000) + sel.length * 7) % liste.length]
  const s = (n: number) => (n > 1 ? 's' : '')

  if (test) messages.push({ cle: '', type: 'test', titre: '✅ Ça marche. Malheureusement pour toi.',
    texte: 'Je pourrai désormais te harceler le matin, le midi, avant ta séance, le soir et au coucher. Bienvenue 😈', onglet: 'jour' })

  // ☀️ Bilan du matin (seulement si le QCM n'est pas encore rempli)
  if (!test && hm >= 450 && hm < 690 && !d.journal.some((q) => q.jour === jour) && !(await dejaEnvoye(`matin_${jour}`))) {
    const a = analyseDuJour(d)
    if (!a.recup) {
      messages.push({ cle: `matin_${jour}`, type: 'matin', onglet: 'jour', ...varier([
        { titre: '☀️ Ta montre boude', texte: 'Ta nuit est coincée dans ta montre. Ouvre Garmin Connect 10 secondes, puis 🔄. Je ne lis pas dans les pensées (pas encore).' },
        { titre: '☀️ Nuit introuvable', texte: 'Soit tu n\'as pas dormi, soit ta montre n\'a rien envoyé. Synchronise-la, on tranchera après.' },
      ], 'matin-vide') })
    } else {
      const r = a.recup.score, eff = `effort conseillé ${a.effortMin}-${a.effortMax}`
      const options = a.recup.couleur === '🟢' ? [
        { titre: `☀️ ${r} % 🟢 Tu es une machine`, texte: `Corps prêt, ${eff}. Plus aucune excuse valable. Le QCM d'abord (30 s), la gloire ensuite.` },
        { titre: `☀️ Récup ${r} % 🟢`, texte: `Vert. Tout vert. Si tu ne pousses pas aujourd'hui, c'est de la paresse officielle. ${eff}. QCM ?` },
      ] : a.recup.couleur === '🟡' ? [
        { titre: `☀️ Récup ${r} % 🟡 Mouais`, texte: `Pas la forme olympique, pas la cata non plus. ${eff}. Remplis le QCM, qu'on comprenne ce qui s'est passé hier soir 👀` },
        { titre: `☀️ ${r} % 🟡 Journée « technique »`, texte: `Traduction : on garde de la marge, on ne joue pas les héros. ${eff}. QCM (30 s) ?` },
      ] : [
        { titre: `☀️ ${r} % 🔴 Aïe`, texte: `Ton corps a déposé une réclamation officielle. ${eff}, et ce n'est pas négociable. Le QCM va nous dire qui est coupable.` },
        { titre: `☀️ Récup ${r} % 🔴`, texte: `Rouge. Comme un feu. Comme « stop ». Aujourd'hui : repos, mobilité, eau. Dis-moi tout dans le QCM.` },
      ]
      messages.push({ cle: `matin_${jour}`, type: 'matin', onglet: 'qcm', ...varier(options, 'matin') })
    }
  }

  // 🥪 Point de midi : déjà des missions faites ?
  if (!test && hm >= 735 && hm < 840 && !(await dejaEnvoye(`midi_${jour}`))) {
    const ms = missionsDuJour(jour), manuelles = ms.filter((m) => !m.auto)
    const faites = manuelles.filter((m) => faite(d, m, jour)).length
    if (faites < manuelles.length) messages.push({ cle: `midi_${jour}`, type: 'midi', onglet: 'vie', ...(faites === 0 ? varier([
      { titre: `🥪 Midi, 0/${manuelles.length} mission${s(manuelles.length)}`, texte: 'La journée est à moitié finie. Tes missions, elles, n\'ont même pas commencé. Juste une, pendant ta pause ?' },
      { titre: '🥪 Pause déj, petit point', texte: `Zéro mission cochée. Je ne juge pas. Enfin si, un peu. Il en reste ${manuelles.length} : ${manuelles.map((m) => m.emoji).join(' ')}` },
    ], 'midi0') : varier([
      { titre: `🥪 ${faites}/${manuelles.length}, pas mal`, texte: `Bien lancé. Il en reste ${manuelles.length - faites} : ${manuelles.filter((m) => !faite(d, m, jour)).map((m) => `${m.emoji} ${m.titre}`).join(' · ')}` },
      { titre: '🥪 Mi-temps', texte: `${faites} mission${s(faites)} dans la poche, ${manuelles.length - faites} à aller chercher. La journée parfaite est encore jouable ✨` },
    ], 'midi1')) })
  }

  // 🏋️ Séance du jour (45 min avant l'horaire prévu), si elle n'est pas encore faite
  const jsem = maintenant.getDay()
  const cleSeance = PLANNING.A[jsem]
  const horaire = HORAIRES[jsem]?.match(/(\d+)h(\d*)/)
  if (!test && cleSeance && horaire && !(await dejaEnvoye(`seance_${jour}`))) {
    const debutSeance = +horaire[1] * 60 + +(horaire[2] || 0)
    const dejaFaite = d.seances.some((x) => x.jour === jour) || d.activites.some((x) => x.jour === jour && x.type === 'strength_training')
    if (!dejaFaite && hm >= debutSeance - 60 && hm <= debutSeance - 10) {
      const a = analyseDuJour(d), nom = SEANCES[cleSeance].nom.split(' · ')[0]
      const version = a.recup?.couleur === '🔴' ? ' version récup active (récup dans le rouge)' : a.recup?.couleur === '🟡' ? ' version allégée' : ''
      messages.push({ cle: `seance_${jour}`, type: 'seance', onglet: 'seances', ...varier([
        { titre: `🏋️ ${nom} à ${HORAIRES[jsem]}`, texte: `Ta séance${version} commence bientôt. Le sol t'attend, et il ne va pas se repousser tout seul.` },
        { titre: `🏋️ ${HORAIRES[jsem]}, ${nom}`, texte: `Rappel amical${version}. La full planche ne va pas venir te chercher en Uber. Échauffe tes poignets 🖐️` },
        { titre: '🏋️ C\'est bientôt l\'heure', texte: `${nom}${version} à ${HORAIRES[jsem]}. Prépare ton tapis, ta motivation et ton ego.` },
      ], 'seance') })
    }
  }

  // 🎯 Missions du jour pas encore faites (le soir)
  if (!test && hm >= 1230 && hm < 1380 && !(await dejaEnvoye(`missions_${jour}`))) {
    const reste = missionsDuJour(jour).filter((m) => !m.auto && !faite(d, m, jour))
    const liste = reste.map((m) => `${m.emoji} ${m.titre}`).join(' · ')
    const perte = reste.length * -XP_VIE.rateJour
    if (reste.length) messages.push({ cle: `missions_${jour}`, type: 'missions', onglet: 'vie', ...varier([
      { titre: `🎯 ${reste.length} mission${s(reste.length)} en souffrance`, texte: `${liste}. À minuit, je te retire ${perte} XP sans aucune pitié. Tic tac ⏰` },
      { titre: `🎯 Il te reste ${reste.length} mission${s(reste.length)}`, texte: `${liste}. Tu peux encore sauver ta journée. Ou perdre ${perte} XP. Ton choix 🤷` },
      { titre: '🎯 Petit rappel totalement neutre', texte: `${liste}. Ça serait dommage de rater ta journée parfaite pour si peu, non ? (−${perte} XP à minuit)` },
    ], 'missions') })
  }

  // 🛏️ Heure du coucher (45 min avant l'heure conseillée)
  const soiree = hm < 300 ? decaler(jour, -1) : jour
  const levers = d.sommeil.filter((x) => x.jour > decaler(soiree, -7) && x.jour <= soiree).map((x) => minutes(x.lever)).filter((m): m is number => m != null)
  if (!test && levers.length && !(await dejaEnvoye(`coucher_${soiree}`))) {
    const leverMoy = levers.reduce((a, b) => a + b, 0) / levers.length
    const besoin = besoinCetteNuit(d, effortMaintenant(d, maintenant).valeur)
    let coucher = leverMoy - besoin.total - ENDORMISSEMENT_MIN          // en minutes depuis minuit (peut être négatif)
    if (coucher < 12 * 60) coucher += 1440                              // la nuit : 23h30 = 1410, 0h30 = 1470
    const t = hm < 12 * 60 ? hm + 1440 : hm
    if (t >= coucher - 60 && t <= coucher - 15) messages.push({ cle: `coucher_${soiree}`, type: 'coucher', onglet: 'jour', ...varier([
      { titre: `🛏️ Au lit vers ${hhmm(coucher)}`, texte: `Pour dormir ${duree(besoin.total)}. Ce TikTok ne va pas améliorer ta VFC. Moi si. Enfin, ton lit.` },
      { titre: `🛏️ ${hhmm(coucher)}, dodo`, texte: `Tu as besoin de ${duree(besoin.total)} cette nuit. Chaque heure en plus = +7 points de récup chez toi. Ce sont tes chiffres, pas les miens.` },
      { titre: '🛏️ Le lit t\'appelle', texte: `Vise ${hhmm(coucher)} pour ${duree(besoin.total)} de sommeil. Ta full planche se construit aussi en dormant (si si).` },
    ], 'coucher') })
  }

  // 🚨 Surcharge : charge qui monte + corps qui ne suit pas (même règle que le conseil de l'app)
  if (!test && hm >= 480 && hm < 690 && !(await dejaEnvoye(`surcharge_${jour}`))
    && !(await dejaEnvoye(`surcharge_${decaler(jour, -1)}`)) && !(await dejaEnvoye(`surcharge_${decaler(jour, -2)}`))) {
    const recups = d.recup.filter((r) => r.jour <= jour)
    const alerte = surcharge({
      charge: d.effort.filter((e) => e.jour < jour).map((e) => e.points_total),
      vfc: recups.map((r) => r.vfc_ms), vfcRef: recups.map((r) => r.vfc_reference_ms),
      fcRepos: recups.map((r) => r.fc_repos_bpm), fcRef: recups.map((r) => r.fc_reference_bpm),
    })
    if (alerte) {
      const r = alerte.ratio.toFixed(1).replace('.', ',')
      const signes = [alerte.baisseVfc != null && alerte.baisseVfc >= 5 && `VFC −${Math.round(alerte.baisseVfc)} %`,
        alerte.hausseFc != null && alerte.hausseFc >= 2 && `FC repos +${Math.round(alerte.hausseFc)} bpm`].filter(Boolean).join(', ')
      messages.push({ cle: `surcharge_${jour}`, type: 'surcharge', onglet: 'jour', ...(alerte.niveau === '🛑' ? varier([
        { titre: '🚨 Surcharge détectée', texte: `Charge ${r}× ton mois, ${signes}. Ton corps a arrêté de suivre. 2-3 jours légers, sinon c'est la blessure qui choisira pour toi.` },
        { titre: '🚨 Stop, on lève le pied', texte: `${signes}, avec une charge ${r}× ta moyenne. Ce n'est pas la motivation qui manque, c'est la récup. Mobilité et technique.` },
      ], 'surcharge-stop') : varier([
        { titre: '⚠️ Ça commence à tirer', texte: `Charge ${r}× ton mois et ${signes}. Séance courte, zéro record aujourd'hui. On regarde demain matin.` },
        { titre: '⚠️ Petit signal de fatigue', texte: `${signes} pendant que ta charge grimpe (${r}×). Rien de grave si tu lèves un peu le pied maintenant.` },
      ], 'surcharge-attention')) })
    }
  }

  // ⚠️ Synchro en panne : aucune synchro réussie depuis 12 h (session Garmin expirée, Garmin qui bloque…)
  const derniereSynchro = Number(await coffre('derniere_maj')) * 1000
  const heuresSansSynchro = derniereSynchro ? (maintenant.getTime() - derniereSynchro) / 3600000 : 0
  if (!test && heuresSansSynchro >= 12 && hm >= 450 && hm < 1380 && !(await dejaEnvoye(`panne_${jour}`))) {
    const h = Math.floor(heuresSansSynchro)
    messages.push({ cle: `panne_${jour}`, type: 'panne', onglet: 'jour', ...varier([
      { titre: '⚠️ Plus de nouvelles de Garmin', texte: `Aucune synchro depuis ${h} h. La session Garmin a sûrement expiré : lance « Mettre à jour Garmin Coach » sur le PC (1 min).` },
      { titre: `⚠️ Synchro en panne depuis ${h} h`, texte: 'Je travaille avec des données périmées. Double-clique « Mettre à jour Garmin Coach » sur le PC pour me reconnecter.' },
    ], 'panne') })
  }

  // 🎬 Wrapped du dimanche soir
  if (!test && maintenant.getDay() === 0 && hm >= 1140 && hm < 1380 && !(await dejaEnvoye(`wrapped_${lundi(jour)}`))) {
    const w = wrapped(d, lundi(jour))
    const bouts = [
      w.recup.moy != null && `récup ${Math.round(w.recup.moy)} %`,
      w.sport.seances + w.sport.courses > 0 && `${w.sport.seances + w.sport.courses} séance${w.sport.seances + w.sport.courses > 1 ? 's' : ''}`,
      w.records.length > 0 && `${w.records.length} record${w.records.length > 1 ? 's' : ''} 🏆`,
    ].filter(Boolean).join(', ')
    messages.push({ cle: `wrapped_${lundi(jour)}`, type: 'wrapped', onglet: 'wrapped', ...varier([
      { titre: '🎬 Ton Wrapped de la semaine est prêt', texte: `${bouts ? `${bouts[0].toUpperCase()}${bouts.slice(1)}… ` : ''}et ton titre de la semaine t'attend. Spoiler : ${w.titre.emoji}` },
      { titre: `🎬 Semaine bouclée : ${w.titre.emoji} ${w.titre.nom}`, texte: `${bouts ? `${bouts[0].toUpperCase()}${bouts.slice(1)}. ` : ''}Viens voir le reste, ça prend 30 secondes.` },
    ], 'wrapped') })
  }

  // 📆 Fin de semaine (dimanche)
  if (!test && maintenant.getDay() === 0 && hm >= 1050 && hm < 1380 && !(await dejaEnvoye(`semaine_${lundi(jour)}`))) {
    const reste = missionsDeLaSemaine(lundi(jour)).filter((m) => compteHebdo(d, m, lundi(jour)) < m.cible)
    const liste = reste.map((m) => `${m.emoji} ${m.titre} (${compteHebdo(d, m, lundi(jour))}/${m.cible})`).join(' · ')
    if (reste.length) messages.push({ cle: `semaine_${lundi(jour)}`, type: 'semaine', onglet: 'vie', ...varier([
      { titre: `📆 Dimanche soir, ${reste.length} mission${s(reste.length)} en retard`, texte: `${liste}. Il te reste quelques heures pour éviter −${reste.length * -XP_VIE.rateHebdo} XP. Pas de pression. (Si, un peu.)` },
      { titre: '📆 Dernière chance de la semaine', texte: `${liste}. Lundi, c'est trop tard, et je n'accepte pas les excuses.` },
    ], 'semaine') })
  }

  let envoyes = 0, retires = 0
  if (simulation) { for (const m of messages) console.log(`[${m.type}] ${m.titre}
    ${m.texte}`); return }
  for (const m of messages) {
    for (const a of abonnes) {
      if (m.type !== 'test' && a.prefs[m.type] === false) continue
      try {
        await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } },
          JSON.stringify({ titre: m.titre, texte: m.texte, onglet: m.onglet, tag: m.type }), { TTL: 3 * 3600 })
        envoyes++
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) { await sql`DELETE FROM notif_abonnements WHERE id = ${a.id}`; retires++ }
        else console.log(`::warning::Envoi refusé (code ${e?.statusCode ?? '?'})`)
      }
    }
    if (m.cle) await sql`INSERT INTO notif_envois (cle) VALUES (${m.cle}) ON CONFLICT (cle) DO NOTHING`
  }
  console.log(`::notice::${envoyes} notification(s) envoyée(s)${retires ? `, ${retires} abonnement(s) expiré(s) retiré(s)` : ''}`)
}

principal().catch((e) => { console.log(`::error::Erreur (${e?.name ?? 'inconnue'})`); process.exitCode = 1 }).finally(() => sql.end())

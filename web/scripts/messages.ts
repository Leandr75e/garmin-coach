/**
 * 🎭 Les messages de ton coach : ce qu'il peut dire, et quand. Ton : drama queen, joueur, accrocheur. Jamais méchant,
 * et tout doux quand ton corps est dans le rouge. Aucun envoi ici : scripts/notifier.ts s'en charge.
 *
 *  ☀️ matin        (7h30-10h30)   récup + programme du jour
 *  🎰 roulette     (9h30-12h)     elle attend que tu la tournes
 *  📝 QCM          (10h30-12h30)  pas encore rempli
 *  🎯 relances     (10h30-12h)    aucune mission faite · (15h-17h) moins de la moitié · (22h15-23h30) dernier appel
 *  🥪 midi         (12h15-14h)    point sur les missions
 *  💎 pierre       (13h30-17h30)  ta pierre fait son show (grade, coffres, humeur)
 *  🍿 potin        (16h-20h)      une rumeur tirée de tes vrais chiffres
 *  🏋️ séance       (1h à 10 min avant) · ratée (1h40 à 3h20 après)
 *  ✨ bravo        (10h-23h)      journée parfaite
 *  🎯 missions     (20h30-22h)    missions pas encore faites
 *  🛏️ coucher      (1h à 15 min avant l'heure conseillée)
 *  📆 semaine · 🗺️ défis · 🚨 surcharge · ⚠️ panne de synchro · 🎬 Wrapped du dimanche
 *
 * 8 messages par jour au maximum, tout compris. Des places sont gardées pour ce qui compte
 * (séance, coucher, missions du soir, Wrapped) : les messages « pour rire » ne peuvent pas les prendre.
 */
import { arsenal } from '../src/lib/arsenal'
import { caracteristiques, rangGlobal } from '../src/lib/caracteristiques'
import { surcharge } from '../src/lib/conseils'
import { decaler, duree, iso, lundi } from '../src/lib/dates'
import { besoinCetteNuit, effortMaintenant } from '../src/lib/direct'
import { analyseDuJour } from '../src/lib/jour'
import { HORAIRES, PLANNING, SEANCES } from '../src/lib/programme'
import { ENDORMISSEMENT_MIN } from '../src/lib/reglages'
import type { Donnees } from '../src/lib/types'
import {
  choixRoulette, clePeriodeMois, clePeriodeSaison, compteHebdo, defiDuMois, etapesFaites, faite, missionsDeLaSemaine, missionsDuJour, queteDeSaison,
  rateMission, statsVie, XP_VIE, type Mission,
} from '../src/lib/vie'
import { wrapped } from '../src/lib/wrapped'

export type Intensite = 'chill' | 'normal' | 'sans-pitie'
export const ORDRE: Intensite[] = ['chill', 'normal', 'sans-pitie']
export const MAX_PAR_JOUR = 8
/** Combien de messages par jour, et écart minimum entre deux (en minutes) */
export const REGLES: Record<Intensite, { max: number; ecart: number }> = {
  chill: { max: 4, ecart: 150 },
  normal: { max: MAX_PAR_JOUR, ecart: 75 },
  'sans-pitie': { max: MAX_PAR_JOUR, ecart: 45 },
}

interface Texte { titre: string; texte: string }
/** urgent : passe même si le dernier message est récent */
export interface Message extends Texte { cle: string; type: string; prio: number; urgent?: boolean; onglet: string }

const minutes = (h: string | null | undefined) => (h ? +h.slice(11, 13) * 60 + +h.slice(14, 16) : null)
const hhmm = (m: number) => { const x = ((Math.round(m / 5) * 5) % 1440 + 1440) % 1440; return `${Math.floor(x / 60)}h${String(x % 60).padStart(2, '0')}` }
const s = (n: number) => (n > 1 ? 's' : '')
const maj = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const milliers = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ' ')

/** Une version différente à chaque fois : on avance d'un cran par jour, donc jamais deux jours de suite la même */
export function varier<T>(liste: T[], sel: string, jour: string): T {
  let h = 0
  for (const c of sel) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return liste[(h + Math.round(Date.parse(`${jour}T12:00:00Z`) / 86400000)) % liste.length]
}

/** La journée du coach change à 5h : un message à 0h30 compte encore pour la veille */
export const journee = (t: Date) => iso(new Date(t.getTime() - 5 * 3600000))

export const MESSAGE_TEST: Message = {
  cle: '', type: 'test', prio: 100, urgent: true, onglet: 'jour',
  titre: '🎭 Le rideau se lève', texte: 'Moi, tes missions, ta pierre : un seul téléphone, le tien. Jusqu\'à 8 apparitions par jour. Garde tes applaudissements pour la fin.',
}

export interface Contexte { d: Donnees; maintenant: Date; deja: (cle: string) => boolean; intensite: Intensite; derniereSynchro: number | null }

/** Tous les messages possibles à cet instant */
export function candidats({ d, maintenant, deja, intensite, derniereSynchro }: Contexte) {
  const hm = maintenant.getHours() * 60 + maintenant.getMinutes(), jour = iso(maintenant), jsem = maintenant.getDay()
  const messages: Message[] = []
  const ajouter = (m: Omit<Message, 'titre' | 'texte'>, sel: string, versions: Texte[]) => { if (!deja(m.cle)) messages.push({ ...m, ...varier(versions, sel, jour) }) }

  // --- Ce qu'il faut savoir sur ta journée
  const a = analyseDuJour(d, jour), r = a.recup
  const qcmFait = d.journal.some((q) => q.jour === jour)
  const joursQcm = new Set(d.journal.map((q) => q.jour))
  let serie = 0
  for (let j = decaler(jour, -1); joursQcm.has(j); j = decaler(j, -1)) serie++
  const toutes = missionsDuJour(jour, d)
  const manuelles = toutes.filter((m) => !m.auto)
  const restantes = manuelles.filter((m) => !faite(d, m, jour))
  const total = manuelles.length, reste = restantes.length, faites = total - reste
  const parfaite = toutes.every((m) => faite(d, m, jour))
  const nomme = (m: Mission) => `${m.emoji} ${m.titre}`
  const premiere = restantes[0] ? nomme(restantes[0]) : ''
  // Au-delà de deux missions, l'iPhone couperait le texte : on résume
  const liste = reste > 2 ? `${restantes.slice(0, 2).map(nomme).join(' · ')} · et ${reste - 2} autre${s(reste - 2)}` : restantes.map(nomme).join(' · ')
  const perte = restantes.reduce((t, m) => t + rateMission(m, d, jour), 0)

  const cleSeance = PLANNING.A[jsem], heure = HORAIRES[jsem]
  const horaire = heure?.match(/(\d+)h(\d*)/)
  const debutSeance = horaire ? +horaire[1] * 60 + +(horaire[2] || 0) : null
  const nomSeance = cleSeance ? SEANCES[cleSeance].nom.split(' · ')[0] : null
  const seanceFaite = d.seances.some((x) => x.jour === jour) || d.activites.some((x) => x.jour === jour && x.type === 'strength_training')

  // Heure de coucher conseillée (minutes depuis minuit ; 23h30 = 1410, 0h30 = 1470)
  const soiree = journee(maintenant)
  const levers = d.sommeil.filter((x) => x.jour > decaler(soiree, -7) && x.jour <= soiree).map((x) => minutes(x.lever)).filter((m): m is number => m != null)
  const besoin = besoinCetteNuit(d, effortMaintenant(d, maintenant).valeur)
  let coucher: number | null = null
  if (levers.length) {
    coucher = levers.reduce((x, y) => x + y, 0) / levers.length - besoin.total - ENDORMISSEMENT_MIN
    if (coucher < 12 * 60) coucher += 1440
  }

  const plan = [
    cleSeance && heure ? `🏋️ ${nomSeance} à ${heure}` : '🛋️ jour off',
    `🎯 ${total} mission${s(total)}`,
    coucher != null ? `🛏️ lit à ${hhmm(coucher)}` : null,
  ].filter(Boolean).join(' · ')

  // ☀️ Le lever de rideau
  if (hm >= 450 && hm < 630) {
    const m = { cle: `matin_${jour}`, type: 'matin', prio: 60, onglet: qcmFait || !r ? 'jour' : 'qcm' }
    if (!r) ajouter(m, 'brief-vide', [
      { titre: '🕵️ Ta nuit a DISPARU', texte: 'Aucune trace, aucun témoin. Ouvre Garmin Connect 10 secondes, que l\'enquête avance.' },
      { titre: '📵 Ta montre refuse de parler', texte: 'Elle réclame son avocat, et une synchro Garmin Connect. Commence par la synchro.' },
      { titre: '🌫️ Cette nuit ? Quelle nuit ?', texte: 'Je n\'ai rien reçu. Je fais semblant d\'aller bien. Ouvre Garmin Connect, vite.' },
    ])
    else if (r.couleur === '🟢') ajouter(m, 'brief-vert', [
      { titre: `👑 ${r.score} %. Fais place, monde.`, texte: `Ton corps est prêt pour une scène de film. ${plan}.` },
      { titre: `🚨 ALERTE : ${r.score} % de récup`, texte: `C'est presque indécent. Évite de gâcher ça sur un canapé. ${plan}.` },
      { titre: `💚 ${r.score} %. J'en ai pleuré.`, texte: `De joie, rassure-toi. Le tapis rouge est déroulé : ${plan}.` },
      { titre: `🎬 ${r.score} %. Ça tourne !`, texte: `Rôle principal : toi. Figurants : tes excuses. ${plan}.` },
      { titre: `🔋 ${r.score} %. C'est quoi, ton chargeur ?`, texte: `Une énergie pareille un matin, c'est suspect. Profites-en avant l'enquête. ${plan}.` },
    ])
    else if (r.couleur === '🟡') ajouter(m, 'brief-jaune', [
      { titre: `🎭 ${r.score} %. Ni drame, ni gloire.`, texte: `Le suspense est insoutenable : tu peux encore faire basculer l'épisode. ${plan}.` },
      { titre: `🟡 ${r.score} %. « Ça va », dit ton corps`, texte: `Sur le ton de quelqu'un pour qui ça va moyen. On dose. ${plan}.` },
      { titre: `🌤️ ${r.score} %. Éclaircies possibles`, texte: `Bulletin météo de ton corps : variable, avec de belles surprises si tu y vas malin. ${plan}.` },
      { titre: `🍝 ${r.score} %. Al dente.`, texte: `Pas mou, pas dur. Parfait pour une journée propre, sans héroïsme. ${plan}.` },
    ])
    else ajouter(m, 'brief-rouge', [
      { titre: `🕯️ ${r.score} %. Tamisez les lumières.`, texte: 'Ton corps joue sa grande scène d\'agonie. Aujourd\'hui : doux, de l\'eau, et dodo tôt. C\'est aussi de l\'entraînement.' },
      { titre: `🛋️ ${r.score} %. Mode diva autorisé`, texte: 'Peignoir, eau, zéro record. Ordre du médecin (moi, je n\'ai aucun diplôme). Mobilité si tu en as envie.' },
      { titre: `🥀 ${r.score} %. Ton corps écrit un poème`, texte: 'Il est triste et il parle de sommeil. Journée légère, tu reviendras plus fort dans le prochain épisode.' },
    ])
  }

  // 🎰 La roulette n'a pas été tournée
  if (toutes.some((m) => m.auto === 'roulette') && !choixRoulette(d, jour) && hm >= 570 && hm < 720) ajouter({ cle: `roulette_${jour}`, type: 'jeu', prio: 46, onglet: 'vie' }, 'roulette', [
    { titre: '🎰 Elle t\'attend. Elle tremble.', texte: 'La roulette n\'a pas tourné ce matin. Peut-être une légendaire. Peut-être pas. Le suspense me tue.' },
    { titre: '🎰 Un geste, un destin', texte: 'Des cartes sont posées face cachée et te jugent en silence. Viens en retourner une.' },
    { titre: '🎰 Le casino a ouvert sans toi', texte: 'Entrée gratuite, aucun croupier, un seul joueur attendu : toi. Fais tourner.' },
    { titre: '🔮 J\'ai vu ton avenir…', texte: '…mais il est coincé dans la roulette. Libère-le, c\'est l\'affaire de 5 secondes.' },
  ])

  // 📝 Le QCM n'est toujours pas fait
  if (!qcmFait && hm >= 630 && hm < 750) ajouter({ cle: `qcm_${jour}`, type: 'relance', prio: 50, onglet: 'qcm' }, serie >= 2 ? 'qcm-serie' : 'qcm', serie >= 2 ? [
    { titre: `🔥 ${serie} jours de série. Au bord du vide.`, texte: 'Elle s\'accroche d\'un doigt à la falaise. Ton QCM, c\'est la corde. Lance la corde !' },
    { titre: `🚑 Ta série de ${serie} jours est aux urgences`, texte: 'Pronostic : excellent, si tu remplis le QCM. Dans le cas contraire, préviens la famille.' },
    { titre: `💔 « ${serie} jours, et puis plus rien »`, texte: 'Ta série, en larmes, dans un taxi, sous la pluie. Un QCM et elle revient.' },
  ] : [
    { titre: '📝 Le QCM a mis sa plus belle tenue', texte: 'Il reste une chaise vide à ton nom. 30 secondes suffiront à sécher ses larmes.' },
    { titre: '📝 Un QCM seul, au restaurant', texte: 'Il dit au serveur que tu arrives. Ne le fais pas mentir.' },
    { titre: '🎤 Interview exclusive : TOI', texte: 'Les questions sont prêtes, les micros allumés. Le QCM t\'attend, superstar.' },
  ])

  // 🎯 Fin de matinée : rien n'est coché
  if (total && faites === 0 && hm >= 630 && hm < 720) ajouter({ cle: `matinee_${jour}`, type: 'relance', prio: 42, onglet: 'vie' }, 'matinee', [
    { titre: `🥁 0/${total}. Roulement de tambour…`, texte: `Le public retient son souffle. Premier acte : ${premiere}.` },
    { titre: '👀 Tes missions te regardent dormir', texte: `C'est gênant pour tout le monde. Commence par ${premiere} et on n'en parle plus.` },
    { titre: '🦗 Tu entends ? Des criquets.', texte: `Zéro mission cochée. Fais-les taire : ${premiere}.` },
    { titre: '🎻 Musique triste pour tes missions', texte: `L'orchestre peut passer à quelque chose de plus gai. Il suffit de ${premiere}.` },
  ])

  // 🥪 Midi
  if (reste && hm >= 735 && hm < 840) ajouter({ cle: `midi_${jour}`, type: 'midi', prio: 45, onglet: 'vie' }, faites ? 'midi1' : 'midi0', faites === 0 ? [
    { titre: `🥪 Midi. 0/${total}. Scandale.`, texte: `Même ton sandwich a plus avancé que tes missions. Rattrape-le : ${premiere}.` },
    { titre: '📰 Édition spéciale de midi', texte: `« Rien de coché », confie une source proche (moi). Fais-moi publier un démenti : ${premiere}.` },
    { titre: '🍽️ Au menu : des missions intactes', texte: `Servies fraîches, jamais touchées. Le chef suggère ${premiere}.` },
  ] : [
    { titre: `🍾 ${faites}/${total} ! On garde le champagne au frais`, texte: `Encore ${reste} et je fais sauter le bouchon : ${liste}.` },
    { titre: '🎬 Fin de l\'acte I', texte: `${faites} mission${s(faites)} dans la poche. À l'acte II : ${liste}. Ne quittez pas la salle.` },
    { titre: `🏇 ${faites}/${total}, et ça accélère !`, texte: `Le commentateur perd la voix. Prochain obstacle : ${premiere}.` },
  ])

  // ☕ Après-midi : moins de la moitié des missions
  if (total && faites < total / 2 && hm >= 900 && hm < 1020) ajouter({ cle: `aprem_${jour}`, type: 'relance', prio: 40, onglet: 'vie' }, 'aprem', [
    { titre: '🫠 Je fonds. Fais quelque chose.', texte: `${faites}/${total} à ${hhmm(hm)}. Seul remède connu : ${premiere}.` },
    { titre: '🎢 C\'est là que l\'histoire bascule', texte: `Dans tous les bons films, le héros se réveille à cette heure-ci. Ta réplique : ${premiere}.` },
    { titre: '🚁 On a perdu le héros', texte: `Vu pour la dernière fois à ${faites}/${total}. Si tu te reconnais : ${premiere}.` },
    { titre: '☕ Pause goûter, pause destin', texte: `Un biscuit, puis ${premiere}. Dans cet ordre, je ne suis pas un monstre.` },
  ])

  // 💎 Ta pierre fait son show
  if (hm >= 810 && hm < 1050) {
    const { indice, rang, suivant } = rangGlobal(caracteristiques(d, jour)), coffres = arsenal(d).aOuvrir.length
    const m = { cle: `pierre_${jour}`, type: 'jeu', prio: 38, onglet: 'jour' }
    const ecart = suivant ? suivant.min - indice : 0
    ajouter(m, 'pierre', [
      { titre: '💎 Ta pierre a soupiré', texte: 'Très fort. Pour que tu l\'entendes. Passe la voir, elle fera semblant de ne pas t\'attendre.' },
      suivant ? { titre: `💎 « ${suivant.nom}, ça m'irait bien »`, texte: `Ta pierre se regarde dans le miroir. Il lui manque ${ecart} point${s(ecart)}. Elle a déjà choisi la robe.` }
        : { titre: '🌑 Ta pierre signe des autographes', texte: 'Grade Éclipse, le sommet. Elle te remercie à peine, c\'est une star maintenant.' },
      coffres ? { titre: `🎁 ${coffres} coffre${s(coffres)} fermé${s(coffres)}. Je craque.`, texte: 'Ils font du bruit quand tu n\'es pas là. Ouvre, avant que je perde la raison.' }
        : { titre: '💎 Ta pierre a une réclamation', texte: 'Motif : manque d\'attention. Durée : depuis ta dernière visite. Remède : un petit tour sur elle-même.' },
      { titre: `💎 ${rang.nom}, mais avec du caractère`, texte: 'Ta pierre voulait que tu le saches. Elle a insisté. Longuement. Aide-moi.' },
      reste ? { titre: '💎 Elle brille un peu moins', texte: `Coïncidence ? Il te reste ${reste} mission${s(reste)}. Elle dit ça, elle ne dit rien.` }
        : { titre: '💎 Elle brille. Mets tes lunettes.', texte: 'Tes missions sont faites et elle le raconte à tout le monde. Insupportable. Adorable.' },
    ])
  }

  // 🍿 Le potin : une rumeur, mais avec tes vrais chiffres
  if (hm >= 960 && hm < 1200) {
    const potins: Texte[] = []
    const pas = d.activite_jour.find((x) => x.jour === jour)?.pas
    if (pas && pas >= 1000) potins.push(pas >= 8000
      ? { titre: `👟 ${milliers(pas)} pas ?! Tu fuis qui ?`, texte: 'Tes chaussures demandent une augmentation. Moi, je demande un autographe.' }
      : { titre: `👟 ${milliers(pas)} pas, selon nos sources`, texte: 'Tes baskets auraient été vues près de la porte, prêtes à partir. À confirmer. Par toi.' })
    const parfaites = statsVie(d).serie
    if (parfaites >= 2) potins.push({ titre: `✨ ${parfaites} journées parfaites de suite`, texte: 'Les gens parlent. Surtout moi. Ne casse rien ce soir, je n\'ai pas les nerfs pour ça.' })
    const nuit = d.sommeil.find((x) => x.jour === jour)?.duree_totale_min
    if (nuit) potins.push(nuit >= 450
      ? { titre: `😴 ${duree(nuit)} de sommeil : les aveux`, texte: 'Ton oreiller confirme la relation. C\'est du sérieux entre vous. Même heure ce soir ?' }
      : { titre: `😴 ${duree(nuit)} cette nuit. L'oreiller est vexé.`, texte: 'Il parle de prendre ses distances. Rattrape le coup ce soir, avec des excuses et une heure de plus.' })
    const records = d.progression.filter((x) => x.jour > decaler(jour, -7) && x.jour <= jour
      && d.progression.some((y) => y.exercice === x.exercice && y.jour < x.jour)
      && d.progression.every((y) => y.exercice !== x.exercice || y.jour >= x.jour || y.valeur < x.valeur))
    const record = records.at(-1)
    if (record) potins.push({ titre: '🏆 Le record dont tout le monde parle', texte: `${record.exercice} : ${String(record.valeur).replace('.', ',')} ${record.unite}. L'ancien record a quitté la ville dans la nuit.` })
    if (cleSeance && seanceFaite) potins.push({ titre: '💪 Séance faite. La salle est en deuil.', texte: '« Déjà fini ? », sanglotent les haltères. Bois de l\'eau, mange bien, reste une légende.' })
    potins.push({ titre: '🍿 Rien à signaler. C\'est louche.', texte: 'Une journée aussi calme, dans une série, ça finit toujours par un rebondissement. À toi de l\'écrire.' })
    if (potins.length > 1) potins.pop()
    ajouter({ cle: `potin_${jour}`, type: 'jeu', prio: 33, onglet: 'jour' }, 'potin', potins)
  }

  // 🏋️ Avant la séance
  if (cleSeance && debutSeance != null && !seanceFaite && hm >= debutSeance - 60 && hm <= debutSeance - 10) {
    const m = { cle: `seance_${jour}`, type: 'seance', prio: 90, urgent: true, onglet: 'seances' }
    if (r?.couleur === '🔴') ajouter(m, 'seance-rouge', [
      { titre: `🕊️ ${nomSeance} à ${heure}, version velours`, texte: 'Tu es dans le rouge : technique, mobilité, et sortie de scène élégante. Aucun héros demandé.' },
      { titre: `🧘 ${heure} : la version douce du héros`, texte: `${nomSeance}, en mode récup. Même les divas répètent à mi-voix.` },
    ])
    else {
      const dose = r?.couleur === '🟡' ? ' Version allégée aujourd\'hui, on garde le grand final pour plus tard.' : ''
      ajouter(m, 'seance', [
        { titre: `🎤 Dans ${debutSeance - hm} min, tu entres en scène`, texte: `${nomSeance}, ${heure}. La foule scande ton nom. (La foule, c'est moi.)${dose}` },
        { titre: `🏋️ ${heure}. La gravité te cherche.`, texte: `Elle dit que tu n'oseras pas venir. ${nomSeance} : va lui répondre en personne.${dose}` },
        { titre: '🔔 Ding ding. Dans le coin gauche…', texte: `…toi. Dans le coin droit, ton canapé. ${nomSeance} à ${heure}. J'ai parié sur toi.${dose}` },
        { titre: '🩰 Ta séance a réservé sa soirée', texte: `${nomSeance}, ${heure}. Elle a mis ses belles chaussures et elle regarde l'heure. Échauffe tes poignets.${dose}` },
      ])
    }
  }

  // 👀 Séance ratée (pas de reproche si ton corps est dans le rouge)
  if (cleSeance && debutSeance != null && !seanceFaite && r?.couleur !== '🔴' && hm >= debutSeance + 100 && hm <= debutSeance + 200) ajouter({ cle: `ratee_${jour}`, type: 'seance', prio: 57, onglet: 'seances' }, 'ratee', [
    { titre: '🛋️ Le canapé a gagné le combat ?', texte: `${nomSeance} était prévue à ${heure}. Demande la revanche : 20 minutes, version courte.` },
    { titre: '🥀 J\'avais mis une bougie', texte: `Pour ta séance de ${heure}. Elle a fondu. Si tu l'as faite sans la montre, note-la et je m'excuse à genoux.` },
    { titre: '🔎 Avis de recherche : une séance', texte: `${nomSeance}, vue pour la dernière fois dans ton planning à ${heure}. Récompense : ma fierté.` },
  ])

  // ✨ Journée parfaite
  if (parfaite && hm >= 600) ajouter({ cle: `bravo_${jour}`, type: 'bravo', prio: 65, onglet: 'vie' }, 'bravo', [
    { titre: '👏 STANDING OVATION', texte: `${toutes.length}/${toutes.length}. On me demande de me rasseoir, je refuse. +${XP_VIE.journeeParfaite} XP de bonus.` },
    { titre: '😭 Journée parfaite. Mouchoir, vite.', texte: 'J\'avais préparé un discours pour te disputer. Je l\'ai mangé. Bravo, vraiment.' },
    { titre: '🏛️ On te construit une statue', texte: `Le marbre arrive lundi. En attendant : tout est coché et +${XP_VIE.journeeParfaite} XP de bonus.` },
    { titre: '👑 Tout. Coché. TOUT.', texte: 'Demain matin tu redeviens mortel. Ce soir, profite de la couronne.' },
  ])

  // 🎯 Le soir : missions restantes
  if (reste && hm >= 1230 && hm < 1320) ajouter({ cle: `missions_${jour}`, type: 'missions', prio: 55, urgent: true, onglet: 'vie' }, 'missions', [
    { titre: `🕰️ Minuit approche. ${reste} mission${s(reste)} aussi.`, texte: `${liste}. Comme Cendrillon, sauf que tu perds ${perte} XP au lieu d'une chaussure.` },
    { titre: `🎭 Dernier acte : ${reste} mission${s(reste)}`, texte: `${liste}. ${perte} XP sont attachés sur les rails et le train arrive. Sauve-les !` },
    { titre: `📺 Précédemment, dans ta journée…`, texte: `Il restait ${liste}. Épisode final ce soir. ${perte} XP en jeu.` },
    { titre: `😱 ${reste} mission${s(reste)} abandonnée${s(reste)} dans le noir`, texte: `${liste}. Elles ont peur. Et moi, à minuit, je dois te reprendre ${perte} XP.` },
  ])

  // ⏰ Dernier appel (pas en mode chill)
  if (intensite !== 'chill' && reste && hm >= 1335 && hm < 1410) ajouter({ cle: `dernier_${jour}`, type: 'relance', prio: 58, onglet: 'vie' }, 'dernier', [
    { titre: `💣 ${1440 - hm} min avant minuit`, texte: `${liste}. Fil rouge ou fil bleu ? Coche, c'est plus simple. ${perte} XP à sauver.` },
    { titre: '🎬 La scène du dernier moment', texte: `${liste}. Celle où le héros surgit à la dernière minute. C'est ton entrée !` },
    { titre: '🫀 Mon cœur ne tiendra pas', texte: `${liste}. Encore ${1440 - hm} min. Si une mission est rapide, sauve celle-là et file dormir.` },
  ])

  // 🛏️ Coucher
  if (coucher != null) {
    const t = hm < 12 * 60 ? hm + 1440 : hm
    if (t >= coucher - 60 && t <= coucher - 15) ajouter({ cle: `coucher_${soiree}`, type: 'coucher', prio: 85, urgent: true, onglet: 'jour' }, 'coucher', [
      { titre: `🌙 ${hhmm(coucher)}. Ton lit a sorti les violons.`, texte: `Il te réclame ${duree(besoin.total)}. On ne fait pas attendre quelqu'un d'aussi confortable.` },
      { titre: '📵 Éteins-moi. Oui, moi aussi.', texte: `C'est dur, mais je survivrai. Lit à ${hhmm(coucher)}, ${duree(besoin.total)} de sommeil. Pars sans te retourner.` },
      { titre: '🎭 Rideau.', texte: `Merci au public, merci à tes muscles. Lit à ${hhmm(coucher)}, pour ${duree(besoin.total)} de repos bien mérité.` },
      { titre: '🛏️ Rendez-vous galant ce soir', texte: `${hhmm(coucher)}, tenue : pyjama. Ton oreiller a prévu ${duree(besoin.total)} rien que pour vous deux.` },
    ])
  }

  // 📆 Mercredi soir : mi-parcours des missions de la semaine · dimanche soir : dernière chance
  const l = lundi(jour)
  const hebdos = missionsDeLaSemaine(l), retard = hebdos.filter((m) => compteHebdo(d, m, l) < m.cible), nr = retard.length
  const fmtH = retard.slice(0, 2).map((m) => `${m.emoji} ${m.titre} (${compteHebdo(d, m, l)}/${m.cible})`).join(' · ') + (nr > 2 ? ` · et ${nr - 2} autre${s(nr - 2)}` : '')
  if (jsem === 3 && nr >= Math.ceil(hebdos.length / 2) && hm >= 1080 && hm < 1290) ajouter({ cle: `misemaine_${l}`, type: 'semaine', prio: 35, onglet: 'vie' }, 'misemaine', [
    { titre: '🐪 Mercredi, le milieu du désert', texte: `L'oasis est à quatre jours. À boire en route : ${fmtH}.` },
    { titre: '📆 Entracte de la semaine', texte: `Le public s'inquiète pour ${fmtH}. Rassure-le.` },
  ])
  if (jsem === 0 && nr && hm >= 1050 && hm < 1380) ajouter({ cle: `semaine_${l}`, type: 'semaine', prio: 52, onglet: 'vie' }, 'semaine', [
    { titre: '🌅 Le soleil se couche sur ta semaine', texte: `Musique épique. Il reste, à l'horizon : ${fmtH}. ${nr * -XP_VIE.rateHebdo} XP en jeu.` },
    { titre: '📆 Finale de saison ce soir', texte: `Restent en lice : ${fmtH}. Demain, les scénaristes effacent tout.` },
  ])

  // 🗺️ Défi du mois / quête de saison au point mort (au plus tous les 4 jours)
  const derniereEtape = d.vie_suivi.filter((x) => x.id.startsWith('e_') && x.valeur > 0).map((x) => x.jour).sort().at(-1)
  const recemment = [0, 1, 2, 3].some((k) => deja(`defi_${decaler(jour, -k)}`))
  if (!recemment && (!derniereEtape || derniereEtape < decaler(jour, -6)) && hm >= 1080 && hm < 1230) {
    const projets = [
      { p: defiDuMois(jour), cle: `mois_${clePeriodeMois(jour)}`, nom: 'ton défi du mois' },
      { p: queteDeSaison(jour), cle: `saison_${clePeriodeSaison(jour)}`, nom: 'ta quête de la saison' },
    ].map((x) => ({ ...x, prochaine: x.p.etapes[etapesFaites(d, x.cle, x.p.etapes.length).findIndex((e) => !e)] })).filter((x) => x.prochaine)
    if (projets.length) {
      const x = varier(projets, 'defi-choix', jour)
      ajouter({ cle: `defi_${jour}`, type: 'defis', prio: 36, onglet: 'vie' }, 'defi', [
        { titre: `🕸️ Une araignée a emménagé`, texte: `Dans ${x.nom}, « ${x.p.titre} ». Expulse-la : ${x.prochaine}.` },
        { titre: '🗺️ La carte au trésor prend l\'eau', texte: `« ${x.p.titre} », prochaine étape : ${x.prochaine}. Les pirates ont déjà deux jours d'avance.` },
        { titre: '🐉 Le dragon s\'ennuie', texte: `Il t'attend au bout de « ${x.p.titre} ». Prochaine étape : ${x.prochaine}.` },
      ])
    }
  }

  // 🚨 Surcharge (au plus 1 fois tous les 3 jours). Ici on reste clair : c'est ta santé.
  if (hm >= 480 && hm < 690 && ![1, 2].some((k) => deja(`surcharge_${decaler(jour, -k)}`))) {
    const recups = d.recup.filter((x) => x.jour <= jour)
    const alerte = surcharge({
      charge: d.effort.filter((e) => e.jour < jour).map((e) => e.points_total),
      vfc: recups.map((x) => x.vfc_ms), vfcRef: recups.map((x) => x.vfc_reference_ms),
      fcRepos: recups.map((x) => x.fc_repos_bpm), fcRef: recups.map((x) => x.fc_reference_bpm),
    })
    if (alerte) {
      const ratio = alerte.ratio.toFixed(1).replace('.', ',')
      const signes = [alerte.baisseVfc != null && alerte.baisseVfc >= 5 && `VFC −${Math.round(alerte.baisseVfc)} %`,
        alerte.hausseFc != null && alerte.hausseFc >= 2 && `FC repos +${Math.round(alerte.hausseFc)} bpm`].filter(Boolean).join(', ')
      const m = { cle: `surcharge_${jour}`, type: 'surcharge', prio: 75, urgent: true, onglet: 'jour' }
      if (alerte.niveau === '🛑') ajouter(m, 'surcharge-stop', [
        { titre: '🚨 Stop. Là, je ne joue plus.', texte: `Charge ${ratio}× ton mois, ${signes}. Prends 2-3 jours légers, sinon la blessure choisira pour toi.` },
        { titre: '🚨 On baisse le rideau, pour de vrai', texte: `${signes}, avec une charge ${ratio}× ta moyenne. Il te manque de la récup, pas de la motivation. Mobilité et technique.` },
      ])
      else ajouter(m, 'surcharge-attention', [
        { titre: '⚠️ Ton corps chuchote', texte: `${signes} pendant que ta charge grimpe (${ratio}×). Écoute-le maintenant, il sait aussi crier.` },
        { titre: '⚠️ Ça commence à tirer', texte: `Charge ${ratio}× ton mois et ${signes}. Séance courte, zéro record aujourd'hui.` },
      ])
    }
  }

  // ⚠️ Synchro en panne depuis 12 h
  const h = derniereSynchro ? Math.floor((maintenant.getTime() - derniereSynchro) / 3600000) : 0
  if (h >= 12 && hm >= 450 && hm < 1380) ajouter({ cle: `panne_${jour}`, type: 'panne', prio: 80, urgent: true, onglet: 'jour' }, 'panne', [
    { titre: '💔 Garmin m\'a quitté', texte: `${h} h sans un mot. Lance « Mettre à jour Garmin Coach » sur le PC (1 min), je suis prêt à lui pardonner.` },
    { titre: `📡 ${h} h de silence radio`, texte: 'Je parle à une montre qui ne répond plus. Double-clique « Mettre à jour Garmin Coach » sur le PC.' },
  ])

  // 🎬 Wrapped du dimanche soir
  if (jsem === 0 && hm >= 1140 && hm < 1380) {
    const w = wrapped(d, l), n = w.sport.seances + w.sport.courses
    const bouts = [w.recup.moy != null && `récup ${Math.round(w.recup.moy)} %`, n > 0 && `${n} séance${s(n)}`, w.records.length > 0 && `${w.records.length} record${s(w.records.length)} 🏆`].filter(Boolean).join(', ')
    ajouter({ cle: `wrapped_${l}`, type: 'wrapped', prio: 70, urgent: true, onglet: 'wrapped' }, 'wrapped', [
      { titre: '🎬 L\'avant-première, c\'est ce soir', texte: `${bouts ? `${maj(bouts)}. ` : ''}Ta semaine en film, tapis rouge compris. Ton titre : ${w.titre.emoji} (chut).` },
      { titre: `🏆 Et l'award revient à… ${w.titre.emoji}`, texte: `« ${w.titre.nom} ». ${bouts ? `${maj(bouts)}. ` : ''}Viens chercher ton trophée, prépare un discours.` },
    ])
  }

  // Les messages importants encore à venir aujourd'hui : on leur garde une place
  const aVenir: string[] = []
  const tard = maintenant.getHours() < 5
  if (!tard && cleSeance && debutSeance != null && !seanceFaite && hm <= debutSeance - 10 && !deja(`seance_${jour}`)) aVenir.push('seance')
  if (!tard && reste && hm < 1320 && !deja(`missions_${jour}`)) aVenir.push('missions')
  if (coucher != null && (tard ? hm + 1440 : hm) <= coucher - 15 && !deja(`coucher_${soiree}`)) aVenir.push('coucher')
  if (!tard && jsem === 0 && hm < 1380 && !deja(`wrapped_${l}`)) aVenir.push('wrapped')
  return { messages: messages.sort((x, y) => y.prio - x.prio), restantes, jour, aVenir }
}

/** Le message à envoyer maintenant : le plus important, dans les limites de l'intensité choisie (null = on se tait) */
export function choisir(c: { messages: Message[]; aVenir: string[] }, o: { intensite: Intensite; nbDuJour: number; minutesDepuis: number; voulu: (type: string) => boolean }): Message | null {
  const { max, ecart } = REGLES[o.intensite]
  return c.messages.find((m) => {
    if (m.type === 'test') return true
    if (!o.voulu(m.type) || o.nbDuJour >= max) return false
    if (m.urgent) return true
    const gardees = c.aVenir.filter((t) => t !== m.type && o.voulu(t)).length
    return o.minutesDepuis >= ecart && o.nbDuJour + gardees < max
  }) ?? null
}

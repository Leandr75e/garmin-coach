/**
 * Recalage du carnet : quand tu t'es surestimé, tu repars de ton vrai niveau.
 * Rien n'est effacé : on note ton niveau du jour (note « recalage ») et, pour chaque exercice,
 * l'app ne regarde plus que ce qui est noté depuis ton dernier recalage. Tes records, tes
 * objectifs et tes badges repartent donc de là, et chaque progrès compte dès qu'il arrive.
 */
export const NOTE_RECALAGE = 'recalage'

interface Ligne { jour: string; exercice: string; note: string | null }

/** Garde, pour chaque exercice, ce qui est noté depuis son dernier recalage (tout, s'il n'y en a pas) */
export function apresRecalage<T extends Ligne>(liste: T[]): T[] {
  const depuis: Record<string, string> = {}
  for (const p of liste) if (p.note === NOTE_RECALAGE && !(depuis[p.exercice] >= p.jour)) depuis[p.exercice] = p.jour
  return liste.filter((p) => !depuis[p.exercice] || p.jour >= depuis[p.exercice])
}

/** Un résultat noté le jour même d'un recalage garde la marque « recalage » (sinon l'ancien carnet reviendrait) */
export function garderRecalage<T extends Ligne>(ligne: T, existantes: Ligne[]): T {
  const deja = existantes.some((x) => x.jour === ligne.jour && x.exercice === ligne.exercice && x.note === NOTE_RECALAGE)
  return deja ? { ...ligne, note: NOTE_RECALAGE } : ligne
}

/** Ton vrai niveau (décembre 2026), pré-rempli dans la carte « Recaler mon niveau » */
export const NIVEAU_REEL: Record<string, number> = {
  'Straddle planche': 3, 'Half-lay planche': 0, 'Full planche': 0,
  'OAH straddle bras gauche': 5, 'OAH straddle bras droit': 5,
  'OAH candlestick bras gauche': 3, 'OAH candlestick bras droit': 3,
  "HSPU d'affilée": 13,
}

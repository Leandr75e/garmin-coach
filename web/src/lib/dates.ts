// Petites aides pour les dates (toujours en heure locale, au format "AAAA-MM-JJ")
export const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const aujourdhui = () => iso(new Date())
export const decaler = (jour: string, jours: number) => {
  const d = new Date(jour + 'T12:00:00')
  d.setDate(d.getDate() + jours)
  return iso(d)
}
export const lundi = (jour: string) => {
  const d = new Date(jour + 'T12:00:00')
  return decaler(jour, -((d.getDay() + 6) % 7))
}
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
export const dateLongue = (jour: string) => {
  const d = new Date(jour + 'T12:00:00')
  return `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}`
}
export const dateCourte = (jour: string) => `${jour.slice(8, 10)}/${jour.slice(5, 7)}`
export const duree = (min: number | null | undefined) =>
  min == null ? '–' : `${Math.floor(min / 60)}h${String(Math.round(min % 60)).padStart(2, '0')}`
export const nb = (x: number | null | undefined, decimales = 0) =>
  x == null || Number.isNaN(x) ? '–' : x.toFixed(decimales).replace('.', ',')

/**
 * Les huit grades de l'app, du plus brut au plus rare. Ils servent partout : ta pierre, les trophées, le récap du mois.
 * « min » : l'indice (moyenne de tes 6 caractéristiques) à partir duquel ta pierre prend ce grade.
 */
export const GRADES = [
  { nom: 'Brut', min: 0, couleur: '#8d929c' },
  { nom: 'Quartz', min: 20, couleur: '#cfc8ee' },
  { nom: 'Ambre', min: 32, couleur: '#f0a35e' },
  { nom: 'Saphir', min: 44, couleur: '#5aa9f0' },
  { nom: 'Émeraude', min: 56, couleur: '#3ddc97' },
  { nom: 'Rubis', min: 68, couleur: '#f0697a' },
  { nom: 'Diamant', min: 80, couleur: '#b9f2ff' },
  { nom: 'Éclipse', min: 92, couleur: '#8f74f7' },
] as const
export const stadeDe = (indice: number) => GRADES.reduce((s, g, i) => (indice >= g.min ? i : s), 0)

/** Mélange deux couleurs (t = part de la seconde) */
export function melange(a: string, b: string, t: number): string {
  const c = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), x = c(a), y = c(b)
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`
}
/** Les couleurs que la pierre donne à l'app (le thème Aurore). Le caillou brut est gris : des boutons clairs, pas éteints. */
export const teintes = (stade: number, astre: string) => {
  const c = stade === 0 ? '#dfe2e8' : GRADES[stade].couleur
  return {
    accent: [c, stade === 0 ? '#aeb4bf' : melange(c, '#5aa9f0', 0.32)] as const,
    texte: stade === 7 ? '#ffffff' : '#05100c',
    halos: [melange(astre, '#05060a', 0.58), melange(c, '#05060a', 0.66)] as const,
    couronne: [melange(c, '#ffffff', 0.45), c, astre] as const,
  }
}

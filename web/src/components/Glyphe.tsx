/** Les pictos de l'app (traits fins) et leurs montures hexagonales : tout est serti comme une pierre. */
import type { CSSProperties, ReactNode } from 'react'

const TRACES = {
  // Les 6 caractéristiques
  force: 'M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11',
  endurance: 'M13.6 4.4a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0M7.5 10.4 12 8l2.5 3.5 3.5.8M13 9.5 10.5 14l3.5 3-1 4.5M10.5 14 8.5 17H4.5',
  recup: 'M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1Z',
  discipline: 'M12 2.5c.8 4.2 6 6.3 6 11.5a6 6 0 0 1-12 0c0-2.2 1-3.7 2.2-4.7 0 1.9.8 3 2 3.2-.3-3.5 0-6.8 1.8-10Z',
  ambition: 'M2.5 19.5 9 8l4 6.5 2.5-3.5 6 8.5ZM9 8V3.5l4 1.5-4 1.5',
  vitalite: 'M13.5 2.5 5 13.5h6l-.8 8L19 10.5h-6Z',
  // L'app
  jour: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
  missions: 'M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9ZM8.6 12.2l2.4 2.4 4.6-5',
  bilan: 'M4 20V11M9.3 20V5M14.7 20v-6M20 20V8.5',
  pierre: 'M12 2.8 20 7.4v9.2l-8 4.6-8-4.6V7.4ZM12 7.6l3.8 2.2v4.4L12 16.4l-3.8-2.2V9.8ZM12 2.8v4.8M20 7.4l-4.2 2.4M20 16.6l-4.2-2.4M12 21.2v-4.8M4 16.6l4.2-2.4M4 7.4l4.2 2.4',
  sync: 'M19.5 8.5A8.2 8.2 0 0 0 4.6 9M4.5 4.5V9H9M4.5 15.5A8.2 8.2 0 0 0 19.4 15M19.5 19.5V15H15',
  journal: 'M7 3.5h10a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5ZM9 8.5h6M9 12h6M9 15.5h3.5',
  tirage: 'M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 1 0 0-17ZM12 3.5v17M4.6 7.8l14.8 8.4M4.6 16.2l14.8-8.4',
  trophee: 'M7.5 4h9v5a4.5 4.5 0 0 1-9 0ZM7.5 5.5h-3v1.5a3 3 0 0 0 3 3M16.5 5.5h3v1.5a3 3 0 0 1-3 3M12 13.5V17M8.5 20h7M9.5 17h5v3h-5Z',
  badge: 'M12 3l5.2 3v6L12 15l-5.2-3V6ZM8.5 13.2 7 21l5-2.8L17 21l-1.5-7.8',
  reglages: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  calendrier: 'M5.5 5.5h13A1.5 1.5 0 0 1 20 7v11.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5V7a1.5 1.5 0 0 1 1.5-1.5ZM4 10h16M8.5 3v4M15.5 3v4',
  loupe: 'M4.5 10.5a6 6 0 1 0 12 0a6 6 0 1 0-12 0M15 15l5 5',
  courbe: 'M3.5 17.5 9 11l4 3.5 7-8.5M15.5 6H20v4.5',
  monde: 'M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0M3.5 12h17M12 3.5c3 2.6 3 14.4 0 17M12 3.5c-3 2.6-3 14.4 0 17',
  film: 'M4.5 5h15v14h-15ZM8.5 5v14M15.5 5v14M4.5 9.7h4M4.5 14.3h4M15.5 9.7h4M15.5 14.3h4',
  coeur: 'M12 20s-8-4.7-8-10.4A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 8 2.4C20 15.3 12 20 12 20Z',
  pouls: 'M2.5 12H7l2.5-6.5 4 13L16 12h5.5',
  poumons: 'M12 3.5V12l-3 2M12 12l3 2M9 7.5c-3 0-5.5 5.5-5.5 10 0 3.5 5.5 3 5.5 0ZM15 7.5c3 0 5.5 5.5 5.5 10 0 3.5-5.5 3-5.5 0Z',
  pile: 'M4.5 8h13A1.5 1.5 0 0 1 19 9.5v5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 3 14.5v-5A1.5 1.5 0 0 1 4.5 8ZM21.5 10.5v3M6.5 11v2M9.5 11v2M12.5 11v2',
  goutte: 'M12 3s6.5 6.8 6.5 11.3a6.5 6.5 0 0 1-13 0C5.5 9.8 12 3 12 3ZM9 14.5a3 3 0 0 0 3 3',
  lit: 'M3.5 18.5v-13M3.5 15.5h17v3M20.5 15.5V13a3 3 0 0 0-3-3H10v5.5M5 11.5a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0',
  idee: 'M9 17.5h6M10 20.5h4M12 3.5a6 6 0 0 0-3.6 10.8c.6.5.9 1.2.9 1.9h5.4c0-.7.3-1.4.9-1.9A6 6 0 0 0 12 3.5Z',
  alerte: 'M12 4 21 19.5H3ZM12 10v4.5M12 17v.2',
  stop: 'M8.3 3.5h7.4l4.8 4.8v7.4l-4.8 4.8H8.3l-4.8-4.8V8.3ZM8 12h8',
  coche: 'M5 12.5 10 17.5 19.5 7',
  sablier: 'M6.5 3.5h11M6.5 20.5h11M8 3.5c0 4.5 8 5.5 8 8.5s-8 4-8 8.5M16 3.5c0 4.5-8 5.5-8 8.5s8 4 8 8.5',
  sac: 'M5.5 8h13l1 12.5h-15ZM8.5 8a3.5 3.5 0 0 1 7 0',
  arbre: 'M12 21v-9M12 15.5l4-3M12 13.5 8.5 11M12 3.5l5 3v5l-5 3-5-3v-5Z',
  palette: 'M12 3.5a8.5 8.5 0 1 0 0 17c1.5 0 2-1 1.6-2.2-.5-1.5.3-2.6 1.9-2.6h1.8a3.2 3.2 0 0 0 3.2-3.4C20.2 7.2 16.5 3.5 12 3.500ZM7.5 12v.1M9.5 8v.1M14 7.500v.1M17 10.500v.1',
  montre: 'M8 7h8a1.5 1.5 0 0 1 1.5 1.500v7A1.5 1.5 0 0 1 16 17H8a1.5 1.5 0 0 1-1.5-1.500v-7A1.5 1.5 0 0 1 8 7ZM9 7l.6-3.500h4.800L15 7M9 17l.6 3.500h4.800L15 17M12 10v2.200l1.5 1',
  cloche: 'M6 16.500V11a6 6 0 0 1 12 0v5.500l1.5 1.500h-15ZM10 20.500h4',
  lecture: 'M8 5.500v13l10.5-6.500Z',
  pause: 'M8.5 6v12M15.5 6v12',
  chevron: 'M9.5 6l6 6-6 6',
} as const
export type NomGlyphe = keyof typeof TRACES
const PLEINS: NomGlyphe[] = ['lecture']

export function Glyphe({ nom, taille = 18, couleur = 'currentColor', trait = 1.7 }: { nom: NomGlyphe; taille?: number; couleur?: string; trait?: number }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill={PLEINS.includes(nom) ? couleur : 'none'} stroke={couleur} strokeWidth={trait} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden style={{ flex: 'none', display: 'inline-block', verticalAlign: '-.18em', width: taille, height: taille }}>
      <path d={TRACES[nom]} />
    </svg>
  )
}

/** Une monture : un hexagone de verre teinté, avec un picto (ou un emoji) au milieu */
export function Monture({ nom, couleur = 'var(--accent)', taille = 40, children }: { nom?: NomGlyphe; couleur?: string; taille?: number; children?: ReactNode }) {
  return (
    <span className="monture" style={{ width: taille, height: taille, '--c': couleur } as CSSProperties}>
      <svg viewBox="0 0 40 40" width={taille} height={taille} aria-hidden>
        <path className="fond" d="M20 1.5 36 10.750v18.500L20 38.5 4 29.250v-18.500Z" />
        <path d="M20 1.5 36 10.75 20 20 4 10.750Z" fill="#fff" fillOpacity=".06" />
        <path d="M36 10.750v18.500L20 38.500V20Z" fill="#000" fillOpacity=".16" />
      </svg>
      {nom ? <Glyphe nom={nom} taille={taille * 0.5} couleur={couleur} /> : <span style={{ fontSize: taille * 0.46, lineHeight: 1 }}>{children}</span>}
    </span>
  )
}

/** Une gemme : un badge gagné est une pierre taillée dans la couleur de sa rareté ; à gagner, elle reste brute */
export function Gemme({ couleur, taille = 46, gagnee = true, anime, children }: { couleur: string; taille?: number; gagnee?: boolean; anime?: boolean; children: ReactNode }) {
  return (
    <span className={`gemme${gagnee ? '' : ' brute'}${anime ? ' vive' : ''}`} style={{ width: taille, height: taille, '--c': couleur } as CSSProperties}>
      <span className="pans" aria-hidden />
      <span className="coeur" style={{ fontSize: taille * 0.4 }}>{children}</span>
    </span>
  )
}

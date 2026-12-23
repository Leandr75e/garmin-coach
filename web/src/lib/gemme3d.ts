/**
 * 💎 La pierre en vraie 3D, dessinée sur un petit canvas (aucune bibliothèque, aucune image).
 *  - tailler(stade) : la forme de la pierre, du caillou cabossé à la gemme la plus fine
 *  - dessiner(...)  : une image de la pierre, éclairée facette par facette selon son inclinaison
 * La forme est toujours un hexagone vu de face (pointe en haut) : c'est la silhouette de toute l'app.
 */
export type V = [number, number, number]
export type RVB = [number, number, number]
interface Face { pts: V[]; n: V; feu: number; genre: 'table' | 'couronne' | 'tranche' | 'culasse' }
export interface Forme { faces: Face[]; coeur: V }

/** Pour chaque stade : bosses, transparence, poli (éclat des facettes), finesse de la taille */
const COUPES = [
  { bosse: 1, clair: 0, poli: 0.12, fin: 0 },
  { bosse: 0.42, clair: 0.4, poli: 0.5, fin: 0 },
  { bosse: 0.14, clair: 0.5, poli: 0.7, fin: 0 },
  { bosse: 0, clair: 0.5, poli: 0.85, fin: 1 },
  { bosse: 0, clair: 0.55, poli: 0.95, fin: 2 },
  { bosse: 0, clair: 0.55, poli: 1.05, fin: 2 },
  { bosse: 0, clair: 0.7, poli: 1.3, fin: 3 },
  { bosse: 0, clair: 0.3, poli: 1.1, fin: 3 },
] as const

export const enRVB = (hex: string): RVB => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
const meler = (a: RVB, b: RVB, t: number): RVB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const css = (c: RVB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`
const NOIR: RVB = [5, 6, 10], BLANC: RVB = [255, 255, 255], OR: RVB = [246, 205, 130]

/** Un nombre « au hasard » mais toujours le même : la pierre ne change pas de forme d'une fois à l'autre */
const hasard = (k: number) => { const x = Math.sin(k * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x) }

/** Six points en cercle. decale = true : tournés d'un demi-cran (au milieu des arêtes de l'autre anneau) */
function anneau(r: number, z: number, decale: boolean, bosse: number, graine: number): V[] {
  return Array.from({ length: 6 }, (_, k): V => {
    const a = -Math.PI / 2 + ((k + (decale ? 0.5 : 0)) * Math.PI) / 3
    const b = (i: number) => (hasard(graine * 10 + k * 3 + i) - 0.5) * bosse
    return [Math.cos(a) * r + b(0) * 0.2, Math.sin(a) * r + b(1) * 0.2, z + b(2) * 0.22]
  })
}

const memo = new Map<number, Forme>()
export function tailler(stade: number): Forme {
  const deja = memo.get(stade)
  if (deja) return deja
  const { bosse, fin } = COUPES[stade]
  const faces: Face[] = []
  const face = (genre: Face['genre'], ...pts: V[]) => {
    let nx = 0, ny = 0, nz = 0, cx = 0, cy = 0, cz = 0
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length]
      nx += (p[1] - q[1]) * (p[2] + q[2]); ny += (p[2] - q[2]) * (p[0] + q[0]); nz += (p[0] - q[0]) * (p[1] + q[1])
      cx += p[0]; cy += p[1]; cz += p[2]
    })
    const l = Math.hypot(nx, ny, nz) || 1, sens = nx * cx + ny * cy + nz * cz < 0 ? -1 : 1
    faces.push({ pts, n: [(nx / l) * sens, (ny / l) * sens, (nz / l) * sens], feu: hasard(faces.length + stade * 31) * 6.28, genre })
  }
  /** Entre deux anneaux alignés : 6 pans. Entre deux anneaux décalés : 12 éclats en étoile */
  const pans = (genre: Face['genre'], a: V[], b: V[], coupe = false) => a.forEach((p, k) => {
    const q = a[(k + 1) % 6], r = b[(k + 1) % 6], s = b[k]
    if (coupe) { face(genre, p, q, s); face(genre, q, r, s) } else face(genre, p, q, r, s)
  })
  const etoile = (genre: Face['genre'], a: V[], b: V[], bApres: boolean) => a.forEach((p, k) => {
    const q = a[(k + 1) % 6], m = b[bApres ? k : (k + 1) % 6], m2 = b[bApres ? (k + 1) % 6 : (k + 2) % 6]
    face(genre, p, q, m); face(genre, q, m, m2)
  })

  const haut = anneau(1, 0.05, false, bosse, 1), bas = haut.map(([x, y, z]): V => [x, y, z - 0.1])
  const zTable = fin === 0 ? 0.46 : 0.54
  let table: V[]
  if (fin === 0) { table = anneau(stade === 0 ? 0.5 : 0.56, zTable, false, bosse, 2); pans('couronne', table, haut, stade === 0) }
  else if (fin === 1) {
    table = anneau(0.5, zTable, false, 0, 2)
    const milieu = anneau(0.8, 0.34, false, 0, 3)
    pans('couronne', table, milieu); pans('couronne', milieu, haut)
  } else if (fin === 2) {
    table = anneau(0.52, zTable, false, 0, 2)
    const milieu = anneau(0.78, 0.31, true, 0, 3)
    etoile('couronne', table, milieu, true); etoile('couronne', milieu, haut, false)
  } else {
    table = anneau(0.5, zTable, true, 0, 2)
    const m1 = anneau(0.72, 0.4, false, 0, 3), m2 = anneau(0.83, 0.23, true, 0, 4)
    etoile('couronne', table, m1, false); etoile('couronne', m1, m2, true); etoile('couronne', m2, haut, false)
  }
  if (stade === 0) table.forEach((p, k) => face('table', p, table[(k + 1) % 6], [-0.07, 0.06, zTable + 0.05]))
  else face('table', ...table)
  pans('tranche', haut, bas)
  const dessous = anneau(0.5, -0.5, true, bosse * 0.6, 5), pointe: V = [0, 0, -0.86]
  etoile('culasse', bas, dessous, true)
  dessous.forEach((p, k) => face('culasse', p, dessous[(k + 1) % 6], pointe))
  const forme: Forme = { faces, coeur: [0, 0, zTable + 0.01] }
  memo.set(stade, forme)
  return forme
}

export type Humeur = 'calme' | 'joie' | 'dodo'
export interface Eclat { fait: boolean; couleur: string }
export interface Pose {
  stade: number; couleur: string
  cx: number; cy: number; rayon: number       // en pixels CSS
  rx: number; ry: number                      // inclinaison (radians)
  t: number                                   // temps, en secondes
  eclat: number                               // 0 (terne) à 1 (elle rayonne)
  humeur: Humeur; yeux: boolean
  regard: [number, number]                    // où elle regarde, de -1 à 1
  tasse: number                               // 0 à 1 : elle se tasse quand on la touche
  eclats?: Eclat[]                            // les éclats en orbite
  simple?: boolean                            // petite taille : pas de dégradés ni de reflets
}

function enveloppe(p: [number, number][]): [number, number][] {
  const l = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cote = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const moitie = (pts: [number, number][]) => {
    const r: [number, number][] = []
    for (const q of pts) { while (r.length > 1 && cote(r[r.length - 2], r[r.length - 1], q) <= 0) r.pop(); r.push(q) }
    r.pop()
    return r
  }
  return [...moitie(l), ...moitie(l.reverse())]
}
const tracer = (ctx: CanvasRenderingContext2D, p: [number, number][]) => {
  ctx.beginPath()
  p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.closePath()
}

/** Les éclats en orbite : pleins et brillants s'ils sont gagnés, à peine tracés sinon */
function orbite(ctx: CanvasRenderingContext2D, o: Pose, devant: boolean) {
  const l = o.eclats
  if (!l?.length) return
  l.forEach((e, i) => {
    const a = o.t * 0.22 + (i / l.length) * Math.PI * 2
    const z = Math.sin(a), fond = 0.5 + 0.5 * z
    if ((z >= 0) !== devant) return
    const x = o.cx + Math.cos(a) * o.rayon * 1.42, y = o.cy + o.rayon * (0.2 + z * 0.4) + Math.sin(o.t * 1.3 + i * 2) * 1.6
    const h = o.rayon * (0.085 + 0.05 * fond), w = h * 0.6
    const c = enRVB(e.couleur), force = 0.45 + 0.55 * fond
    if (!e.fait) {
      tracer(ctx, [[x, y - h], [x + w, y], [x, y + h], [x - w, y]])
      ctx.strokeStyle = css(BLANC, 0.1 + 0.16 * fond); ctx.lineWidth = 1; ctx.stroke()
      return
    }
    const halo = ctx.createRadialGradient(x, y, 0, x, y, h * 2.6)
    halo.addColorStop(0, css(c, 0.5 * force)); halo.addColorStop(1, css(c, 0))
    ctx.fillStyle = halo; ctx.fillRect(x - h * 2.6, y - h * 2.6, h * 5.2, h * 5.2)
    const morceau = (p: [number, number][], k: number) => { tracer(ctx, p); ctx.fillStyle = css(k >= 0 ? meler(c, BLANC, k) : meler(c, NOIR, -k), force); ctx.fill() }
    morceau([[x, y - h], [x, y], [x - w, y]], 0.65); morceau([[x, y - h], [x + w, y], [x, y]], 0.2)
    morceau([[x, y], [x, y + h], [x - w, y]], 0); morceau([[x, y], [x + w, y], [x, y + h]], -0.35)
  })
}

/** Une image de la pierre */
export function dessiner(ctx: CanvasRenderingContext2D, o: Pose) {
  const forme = tailler(o.stade), { clair, poli } = COUPES[o.stade]
  const couleur = enRVB(o.couleur), sombre = o.stade === 7
  const profond = meler(couleur, NOIR, sombre ? 0.9 : 0.74)
  const cx = Math.cos(o.rx), sx = Math.sin(o.rx), cy = Math.cos(o.ry), sy = Math.sin(o.ry)
  const tourner = ([x, y, z]: V): V => { const x1 = x * cy + z * sy, z1 = z * cy - x * sy; return [x1, y * cx - z1 * sx, y * sx + z1 * cx] }
  const ex = o.rayon * (1 + o.tasse * 0.1), ey = o.rayon * (1 - o.tasse * 0.14)
  const ecran = ([x, y, z]: V): [number, number] => { const p = 5 / (5 - z); return [o.cx + x * ex * p, o.cy + y * ey * p] }
  // La lumière vient d'en haut à gauche et respire doucement
  const lx = -0.5 + Math.sin(o.t * 0.6) * 0.09, ly = -0.62, lz = 0.6
  const force = 0.7 + 0.42 * o.eclat

  const teinte = (n: V, feu: number, ajout = 0): RVB => {
    const dif = Math.max(0, n[0] * lx + n[1] * ly + n[2] * lz)
    const miroir = Math.max(0, 2 * (n[0] * lx + n[1] * ly + n[2] * lz) * n[2] - lz)
    const k = (0.08 + 0.63 * dif + 0.16 * poli * Math.sin(feu + o.ry * 9 + o.rx * 7) + ajout) * force
    const base = k <= 0.5 ? meler(profond, couleur, Math.max(0, k * 2)) : meler(couleur, BLANC, Math.min(0.9, (k - 0.5) * 1.5))
    return meler(base, sombre ? OR : BLANC, Math.min(0.85, miroir ** 9 * poli * 0.75 * force))
  }

  if (!o.simple) orbite(ctx, o, false)
  const devant: { f: Face; p: [number, number][]; n: V; z: number }[] = [], derriere: typeof devant = []
  const points: [number, number][] = []
  for (const f of forme.faces) {
    const n = tourner(f.n), pts = f.pts.map(tourner), p = pts.map(ecran)
    const z = pts.reduce((s, q) => s + q[2], 0) / pts.length
    if (f.genre !== 'culasse' || Math.abs(o.ry) > 0.6 || Math.abs(o.rx) > 0.6) points.push(...p)
    ;(n[2] > 0 ? devant : derriere).push({ f, p, n, z })
  }
  devant.sort((a, b) => a.z - b.z)
  ctx.lineJoin = 'round'

  // 1. À travers la pierre, on devine les facettes du dessous
  if (clair > 0 && !o.simple) for (const { p, n, f } of derriere) {
    tracer(ctx, p)
    ctx.fillStyle = css(teinte([-n[0], -n[1], -n[2]], f.feu, 0.1)); ctx.fill()
  }
  // 2. Les facettes du dessus, un peu transparentes, chacune avec son dégradé
  for (const { f, p, n } of devant) {
    const table = f.genre === 'table'
    const opaque = o.simple || clair === 0 ? 1 : 1 - clair * (table ? 0.62 : 0.42)
    tracer(ctx, p)
    if (sombre && table) ctx.fillStyle = css([6, 4, 12], o.simple ? 1 : 0.94)
    else if (o.simple) ctx.fillStyle = css(teinte(n, f.feu, table ? 0.06 : 0))
    else {
      const a = p[0], b = p[p.length >> 1], g = ctx.createLinearGradient(a[0], a[1], b[0], b[1])
      const contraste = table ? 0.05 : 0.11
      g.addColorStop(0, css(teinte(n, f.feu, contraste), opaque)); g.addColorStop(1, css(teinte(n, f.feu, -contraste), opaque))
      ctx.fillStyle = g
    }
    ctx.fill()
    if (!o.simple) {
      ctx.strokeStyle = css(sombre ? OR : BLANC, (o.stade === 0 ? 0.06 : 0.17) + (sombre ? 0.12 : 0)); ctx.lineWidth = 0.8; ctx.stroke()
    }
  }
  // 3. Le contour, comme un liseré de lumière
  const bord = enveloppe(points)
  tracer(ctx, bord)
  if (o.simple) { ctx.strokeStyle = css(meler(couleur, BLANC, 0.5), 0.65); ctx.lineWidth = Math.max(0.8, o.rayon * 0.05); ctx.stroke() }
  else {
    const g = ctx.createLinearGradient(o.cx - ex, o.cy - ey, o.cx + ex, o.cy + ey), l = sombre ? OR : meler(couleur, BLANC, 0.65)
    g.addColorStop(0, css(l, o.stade ? 0.95 * force : 0.3)); g.addColorStop(0.55, css(l, o.stade ? 0.28 : 0.1)); g.addColorStop(1, css(l, o.stade ? 0.5 : 0.12))
    ctx.strokeStyle = g; ctx.lineWidth = 1.5; ctx.stroke()
  }

  // 4. Une lame de lumière traverse la pierre de temps en temps
  if (!o.simple && o.stade > 0) {
    const passage = (o.t % 6.5) / 1.5
    if (passage < 1) {
      ctx.save(); tracer(ctx, bord); ctx.clip()
      const x = o.cx - ex * 1.6 + passage * ex * 3.2, l = ex * 0.34
      const g = ctx.createLinearGradient(x - l, 0, x + l, l * 0.6)
      g.addColorStop(0, css(BLANC, 0)); g.addColorStop(0.5, css(BLANC, (0.1 + o.stade * 0.035) * force)); g.addColorStop(1, css(BLANC, 0))
      ctx.fillStyle = g; ctx.fillRect(o.cx - ex * 1.2, o.cy - ey * 1.2, ex * 2.4, ey * 2.4)
      ctx.restore()
    }
    // Un point scintille sur une arête (les pierres les mieux taillées seulement)
    if (o.stade >= 3) {
      const cycle = 2.7, tour = Math.floor(o.t / cycle), u = (o.t % cycle) / 0.7
      if (u < 1) {
        const [x, y] = bord[Math.floor(hasard(tour) * bord.length)], s = Math.sin(u * Math.PI), h = o.rayon * 0.17 * s * force, w = h * 0.13
        ctx.fillStyle = css(BLANC, 0.9 * s)
        ctx.beginPath()
        ctx.moveTo(x, y - h); ctx.lineTo(x + w, y - w); ctx.lineTo(x + h, y); ctx.lineTo(x + w, y + w); ctx.lineTo(x, y + h); ctx.lineTo(x - w, y + w); ctx.lineTo(x - h, y); ctx.lineTo(x - w, y - w)
        ctx.closePath(); ctx.fill()
      }
    }
  }

  // 5. Le visage, posé sur la table : il tourne avec elle
  const face = tourner([0, 0, 1])[2]
  if (o.yeux && face > 0.2) {
    const u = tourner([1, 0, 0]), v = tourner([0, 1, 0]), [ox, oy] = ecran(tourner(forme.coeur))
    ctx.save()
    ctx.transform(u[0] * ex, u[1] * ey, v[0] * ex, v[1] * ey, ox, oy)
    ctx.translate(o.regard[0] * 0.09, o.regard[1] * 0.08)
    ctx.globalAlpha = Math.min(1, (face - 0.2) * 3)
    ctx.lineCap = 'round'
    const cligne = o.humeur === 'calme' && o.t % 4.7 > 4.55 ? 0.12 : 1
    const oeil = (x: number) => {
      ctx.beginPath()
      if (o.humeur === 'joie') ctx.arc(x, 0.055, 0.078, Math.PI * 1.12, Math.PI * 1.88)
      else if (o.humeur === 'dodo') ctx.arc(x, -0.06, 0.085, Math.PI * 0.2, Math.PI * 0.8)
      else { ctx.moveTo(x, -0.055 * cligne); ctx.lineTo(x, 0.055 * cligne) }
    }
    for (const [large, alpha] of [[0.2, 0.16], [0.085, 1]] as const) {
      ctx.strokeStyle = css(sombre ? meler(OR, BLANC, large < 0.1 ? 0.45 : 0) : BLANC, alpha)
      ctx.lineWidth = o.humeur === 'calme' ? large : large * 0.72
      oeil(-0.155); ctx.stroke(); oeil(0.155); ctx.stroke()
    }
    ctx.restore()
  }
  if (!o.simple) orbite(ctx, o, true)
}

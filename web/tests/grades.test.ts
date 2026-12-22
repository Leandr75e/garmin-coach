import test from 'node:test'
import assert from 'node:assert/strict'
import { GRADES, melange, stadeDe, teintes } from '../src/lib/grades.ts'
import { tailler } from '../src/lib/gemme3d.ts'

test('un grade commence pile à son seuil', () => {
  GRADES.forEach((g, i) => {
    assert.equal(stadeDe(g.min), i)
    if (i) assert.equal(stadeDe(g.min - 1), i - 1)
  })
  assert.equal(stadeDe(100), GRADES.length - 1)
})

test('mélanger deux couleurs reste une couleur valide', () => {
  assert.equal(melange('#000000', '#ffffff', 0), '#000000')
  assert.equal(melange('#000000', '#ffffff', 1), '#ffffff')
  for (let s = 0; s < GRADES.length; s++) {
    const t = teintes(s, '#5aa9f0')
    for (const c of [...t.accent, t.texte, ...t.halos, ...t.couronne]) assert.match(c, /^#[0-9a-f]{6}$/)
  }
})

test('chaque grade a sa pierre, avec des faces dessinables', () => {
  for (let s = 0; s < GRADES.length; s++) {
    const { faces } = tailler(s)
    assert.ok(faces.length >= 8, `${GRADES[s].nom} : ${faces.length} faces`)
    assert.ok(JSON.stringify(faces).indexOf('null') < 0, `${GRADES[s].nom} : une coordonnée n'est pas un nombre`)
  }
})

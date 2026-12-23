/** ✨ Les thèmes animés répondent au doigt : une petite gerbe à chaque appui (pas quand tu fais défiler). Style dans themes-animes.css. */
import { useEffect } from 'react'

const GLYPHES = '01{}<>;=+*/$#'
const MAX = 5   // appuis animés en même temps : au-delà, on laisse le téléphone tranquille

export function EffetToucher({ effet }: { effet: string }) {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const vivants = new Set<HTMLElement>()
    const jaillir = (e: MouseEvent) => {
      if (!e.detail || vivants.size >= MAX) return   // detail 0 = clavier : pas de position
      const n = 9, g = document.createElement('div')
      g.className = 'touche'; g.dataset.effet = effet; g.setAttribute('aria-hidden', 'true')
      g.style.left = `${e.clientX}px`; g.style.top = `${e.clientY}px`
      for (let k = 0; k < n; k++) {
        const i = document.createElement('i')
        i.style.setProperty('--a', `${(k / n) * 360 + Math.random() * 24}deg`)
        i.style.setProperty('--d', `${34 + Math.random() * 30}px`)
        i.style.setProperty('--x', `${(k / (n - 1) - 0.5) * 96 + (Math.random() - 0.5) * 18}px`)
        i.style.animationDelay = `${Math.random() * 70}ms`
        if (effet === 'code') i.textContent = GLYPHES[Math.floor(Math.random() * GLYPHES.length)]
        g.append(i)
      }
      document.body.append(g); vivants.add(g)
      setTimeout(() => { g.remove(); vivants.delete(g) }, 1150)
    }
    // En capture : les boutons qui arrêtent la propagation font aussi leur gerbe
    addEventListener('click', jaillir, { capture: true, passive: true })
    return () => { removeEventListener('click', jaillir, { capture: true }); vivants.forEach((g) => g.remove()) }
  }, [effet])
  return null
}

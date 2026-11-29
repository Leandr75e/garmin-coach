import { useEffect, useRef } from 'react'
import { animate } from 'motion/react'

/** Un nombre qui "compte" jusqu'à sa valeur à l'affichage */
export function Nombre({ valeur, decimales = 0, duree = 1.1 }: { valeur: number; decimales?: number; duree?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const c = animate(0, valeur, {
      duration: duree,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        if (ref.current) ref.current.textContent = v.toFixed(decimales).replace('.', ',')
      },
    })
    return () => c.stop()
  }, [valeur, decimales, duree])
  return <span ref={ref}>0</span>
}

/**
 * ⚡ Un écran chargé « à la demande » : son code n'est pas dans le fichier de démarrage de l'app,
 * ce qui la fait s'ouvrir plus vite. On le précharge en arrière-plan juste après l'ouverture :
 * quand tu touches l'onglet, il est déjà là (pas d'attente, pas de flash de chargement).
 * S'il n'est pas encore arrivé, le <Suspense> le plus proche affiche une zone vide le temps qu'il arrive.
 */
import { lazy, type ComponentType, type JSX } from 'react'

export function paresseux<P extends object>(charger: () => Promise<ComponentType<P>>) {
  let Charge: ComponentType<P> | null = null
  let promesse: Promise<ComponentType<P>> | null = null
  const precharger = () => (promesse ??= charger().then(
    (c) => (Charge = c),
    (e) => { promesse = null; throw e },   // pas de réseau : on réessaiera la prochaine fois
  ))
  const Differe = lazy(async () => ({ default: await precharger() }))
  function Composant(props: P) {
    // Déjà préchargé : affiché tout de suite, sans passer par le chargement
    if (Charge) return <Charge {...props} />
    return <Differe {...(props as P & JSX.IntrinsicAttributes)} />
  }
  return Object.assign(Composant, { precharger })
}

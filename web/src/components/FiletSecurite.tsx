import { Component, type ReactNode } from 'react'
import { viderCache } from '../lib/data'

/**
 * Filet de sécurité : si un écran plante, on affiche un message et un bouton « Réparer »
 * au lieu d'un écran noir. Réparer = effacer la copie des données gardée sur le téléphone et recharger.
 * (Ta connexion et les séances pas encore envoyées sont conservées.)
 */
export class FiletSecurite extends Component<{ children: ReactNode }, { erreur: Error | null }> {
  state = { erreur: null as Error | null }
  static getDerivedStateFromError(erreur: Error) { return { erreur } }

  render() {
    if (!this.state.erreur) return this.props.children
    return (
      <div className="app center">
        <div style={{ maxWidth: 340 }}>
          <div style={{ fontSize: 48 }}>🛠️</div>
          <h1 className="page-title">Oups, un souci</h1>
          <p className="muted">L'application a rencontré une erreur. Le bouton ci-dessous recharge tes données proprement.</p>
          <button className="btn" onClick={() => { viderCache(); location.reload() }}>Réparer et recharger</button>
          <p className="small muted" style={{ marginTop: 16, wordBreak: 'break-word' }}>Détail : {this.state.erreur.message}</p>
        </div>
      </div>
    )
  }
}

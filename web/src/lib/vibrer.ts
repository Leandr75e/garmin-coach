/** Petite vibration au toucher (Android ; ignoré sur iPhone qui ne le permet pas) */
export const vibrer = (ms: number | number[] = 8) => {
  try { navigator.vibrate?.(ms) } catch { /* pas de vibration disponible */ }
}

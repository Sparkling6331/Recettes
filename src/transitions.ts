/** Safari (et tout navigateur sur iPhone) peut laisser une transition d'écran inachevée : sa couche invisible reçoit alors tous les appuis et l'app semble figée. Sans elle, le routeur change d'écran directement et un fondu la remplace. */
export function avoidSafariFreeze(): void {
  if (!navigator.vendor.startsWith('Apple') || !('startViewTransition' in document)) return
  Object.defineProperty(document, 'startViewTransition', { value: undefined })
  document.documentElement.classList.add('fade')
}

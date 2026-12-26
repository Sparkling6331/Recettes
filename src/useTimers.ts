import { useEffect, useState } from 'react'
import { toast } from './messages.ts'
import { createTimers, type Timer } from './timers.ts'
import { useUnsaved } from './update.ts'
import { useWakeLock } from './useWakeLock.ts'

export const timers = createTimers(localStorage, Date.now)

/** Les minuteurs, rafraîchis chaque demi-seconde tant que l'un d'eux tourne. */
export function useTimers(): Timer[] {
  const [list, setList] = useState(timers.list)
  const running = list.some(t => t.state === 'running')
  useEffect(() => {
    const refresh = () => setList(timers.list())
    const stop = timers.subscribe(refresh)
    const tick = running ? setInterval(refresh, 500) : undefined
    document.addEventListener('visibilitychange', refresh)
    return () => { stop(); clearInterval(tick); document.removeEventListener('visibilitychange', refresh) }
  }, [running])
  return list
}

let audio: AudioContext | undefined

/** À appeler pendant un appui : le téléphone interdit sinon le son. */
export function allowSound() {
  try {
    // Sur iPhone, sonne même si le téléphone est en silencieux.
    const session = (navigator as { audioSession?: { type: string } }).audioSession
    if (session) session.type = 'playback'
    audio ??= new AudioContext()
    audio.resume().catch(() => {})
  } catch { /* Sans son, il reste le message et la vibration. */ }
}

function beep() {
  navigator.vibrate?.([300, 150, 300, 150, 300])
  if (!audio) return
  audio.resume().catch(() => {})
  for (let i = 0; i < 9; i++) {
    const at = audio.currentTime + i * .35 + Math.floor(i / 3) * .5
    const tone = audio.createOscillator(), volume = audio.createGain()
    tone.frequency.value = 880
    volume.gain.setValueAtTime(0, at)
    volume.gain.linearRampToValueAtTime(.4, at + .02)
    volume.gain.exponentialRampToValueAtTime(.001, at + .25)
    tone.connect(volume).connect(audio.destination)
    tone.start(at)
    tone.stop(at + .3)
  }
}

/** Sonne sur n'importe quel écran, et retient la mise à jour de l'app tant qu'un minuteur est en cours. */
export function useBell(list: Timer[]) {
  useUnsaved(list.some(t => t.state !== 'done'))
  // Écran éteint, le téléphone suspend l'app et rien ne sonnerait.
  useWakeLock(list.some(t => t.state === 'running'))
  useEffect(() => {
    const due = timers.ring()
    if (!due.length) return
    beep()
    toast(`Minuteur terminé : ${due.map(t => t.label).join(', ')}`)
  }, [list])
}

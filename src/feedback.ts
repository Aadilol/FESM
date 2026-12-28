import { preference, remember } from './preferences.ts'
import { useEffect, useRef, useState } from 'react'

const key = 'fesm-feedback'
export function useFeedback() {
  const [enabled, setEnabled] = useState(() => preference(key) !== 'off')
  const audio = useRef<AudioContext | null>(null)
  const last = useRef(-Infinity)
  function unlock() {
    if (!window.AudioContext) return
    try {
      audio.current ??= new AudioContext()
      if (audio.current.state === 'suspended') void audio.current.resume().catch(() => {})
    } catch { /* Feedback is optional on devices without audio output. */ }
  }
  useEffect(() => {
    if (!enabled) return
    window.addEventListener('pointerup', unlock, true)
    window.addEventListener('keydown', unlock, true)
    return () => {
      window.removeEventListener('pointerup', unlock, true)
      window.removeEventListener('keydown', unlock, true)
      if (audio.current) void audio.current.close().catch(() => {})
      audio.current = null
    }
  }, [enabled])
  function snapSound(haptic = false) {
    if (!enabled || document.hidden || performance.now() - last.current < 80) return
    last.current = performance.now()
    if (haptic) navigator.vibrate?.(8)
    const a = audio.current
    if (!a || a.state === 'closed') return
    const tone = a.createOscillator(), gain = a.createGain()
    gain.gain.value = 0.015
    gain.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.035)
    tone.connect(gain).connect(a.destination)
    tone.start()
    tone.stop(a.currentTime + 0.04)
  }
  function toggleFeedback() {
    if (!enabled) unlock()
    remember(key, enabled ? 'off' : 'on')
    setEnabled(!enabled)
  }
  return { feedback: enabled, toggleFeedback, snapSound }
}

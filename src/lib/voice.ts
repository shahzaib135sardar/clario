import { useCallback, useEffect, useRef, useState } from 'react'

// Voice for the tutor, using the speech features built into the browser:
// nothing is uploaded to a speech service by Clario, and it costs nothing.
// Quality and support depend on the browser and the device's own voices.

type RecognitionResultLike = { isFinal: boolean; 0: { transcript: string } }
type RecognitionEventLike = { resultIndex: number; results: ArrayLike<RecognitionResultLike> }
type RecognitionErrorLike = { error: string }
interface RecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: RecognitionEventLike) => void) | null
  onerror: ((event: RecognitionErrorLike) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type RecognitionCtor = new () => RecognitionLike

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export const canListen = (): boolean => recognitionCtor() !== null
export const canSpeak = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'

/** Reduces a reply to what should be read aloud: no markdown symbols, links or emoji. */
export function toSpeechText(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/[*_~>#|]/g, '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Splits text into sentence-sized pieces; some browsers cut off long utterances. */
export function splitForSpeech(text: string, maxLength = 220): string[] {
  const sentences = text.match(/[^.!?…]+[.!?…]*\s*/g) ?? [text]
  const chunks: string[] = []
  let current = ''
  for (const sentence of sentences) {
    if (current && (current + sentence).length > maxLength) {
      chunks.push(current.trim())
      current = ''
    }
    current += sentence
  }
  if (current.trim()) chunks.push(current.trim())
  return chunks.flatMap((chunk) => {
    if (chunk.length <= maxLength * 1.5) return [chunk]
    const parts: string[] = []
    for (let i = 0; i < chunk.length; i += maxLength) parts.push(chunk.slice(i, i + maxLength))
    return parts
  })
}

const VOICE_HINTS = /(natural|neural|premium|enhanced|google|samantha|ava|allison|daniel|karen|moira|aria|jenny|guy)/i

export function pickVoice(voices: SpeechSynthesisVoice[], lang: string): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null
  const base = lang.slice(0, 2).toLowerCase()
  const sameLang = voices.filter((voice) => voice.lang.toLowerCase().startsWith(base))
  const pool = sameLang.length > 0 ? sameLang : voices
  const exact = pool.filter((voice) => voice.lang.toLowerCase() === lang.toLowerCase())
  const ranked = (exact.length > 0 ? exact : pool).slice().sort((a, b) => Number(VOICE_HINTS.test(b.name)) - Number(VOICE_HINTS.test(a.name)) || Number(b.localService) - Number(a.localService))
  return ranked[0] ?? null
}

const PREFS_KEY = 'clario:voice'
export type VoicePrefs = { readAloud: boolean; handsFree: boolean; rate: number }
const DEFAULT_PREFS: VoicePrefs = { readAloud: true, handsFree: false, rate: 1 }

function loadPrefs(): VoicePrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY)
    if (!raw) return DEFAULT_PREFS
    const parsed = JSON.parse(raw) as Partial<VoicePrefs>
    const rate = typeof parsed.rate === 'number' ? Math.min(1.5, Math.max(0.7, parsed.rate)) : 1
    return { readAloud: parsed.readAloud !== false, handsFree: parsed.handsFree === true, rate }
  } catch {
    return DEFAULT_PREFS
  }
}

export function useVoicePrefs(): [VoicePrefs, (patch: Partial<VoicePrefs>) => void] {
  const [prefs, setPrefs] = useState<VoicePrefs>(loadPrefs)
  const update = useCallback((patch: Partial<VoicePrefs>) => {
    setPrefs((current) => {
      const next = { ...current, ...patch }
      try {
        window.localStorage.setItem(PREFS_KEY, JSON.stringify(next))
      } catch {
        // Storage can be blocked; the choice then lasts for this visit only.
      }
      return next
    })
  }, [])
  return [prefs, update]
}

/** Reads text aloud. `speak` resolves when finished (or stopped). */
export function useSpeaker(rate: number) {
  const [speaking, setSpeaking] = useState(false)
  const voicesRef = useRef<SpeechSynthesisVoice[]>([])
  const runRef = useRef(0)

  useEffect(() => {
    if (!canSpeak()) return
    const load = () => {
      voicesRef.current = window.speechSynthesis.getVoices()
    }
    load()
    window.speechSynthesis.addEventListener?.('voiceschanged', load)
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', load)
      window.speechSynthesis.cancel()
    }
  }, [])

  const stop = useCallback(() => {
    runRef.current += 1
    if (canSpeak()) window.speechSynthesis.cancel()
    setSpeaking(false)
  }, [])

  const speak = useCallback(
    (text: string): Promise<void> => {
      if (!canSpeak()) return Promise.resolve()
      const chunks = splitForSpeech(toSpeechText(text))
      if (chunks.length === 0) return Promise.resolve()
      window.speechSynthesis.cancel()
      runRef.current += 1
      const run = runRef.current
      const lang = document.documentElement.lang || navigator.language || 'en-US'
      const voice = pickVoice(voicesRef.current, lang)
      setSpeaking(true)

      return new Promise<void>((resolve) => {
        let index = 0
        const next = () => {
          if (run !== runRef.current) return resolve()
          if (index >= chunks.length) {
            setSpeaking(false)
            return resolve()
          }
          const utterance = new SpeechSynthesisUtterance(chunks[index])
          index += 1
          utterance.rate = rate
          utterance.lang = voice?.lang ?? lang
          if (voice) utterance.voice = voice
          utterance.onend = next
          utterance.onerror = () => {
            if (run === runRef.current) setSpeaking(false)
            resolve()
          }
          window.speechSynthesis.speak(utterance)
        }
        next()
      })
    },
    [rate],
  )

  return { speak, stop, speaking }
}

export type ListenError = 'not-allowed' | 'no-speech' | 'unsupported' | 'other'

/** Tap-to-talk. Interim words stream into `transcript`; `onFinal` gets the finished sentence. */
export function useListener(onFinal: (text: string) => void, onError?: (error: ListenError) => void) {
  const [listening, setListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const recRef = useRef<RecognitionLike | null>(null)
  const finalRef = useRef(onFinal)
  const errorRef = useRef(onError)
  finalRef.current = onFinal
  errorRef.current = onError

  const stop = useCallback(() => {
    recRef.current?.stop()
  }, [])

  const start = useCallback(() => {
    const Ctor = recognitionCtor()
    if (!Ctor) {
      errorRef.current?.('unsupported')
      return
    }
    recRef.current?.abort()
    const rec = new Ctor()
    rec.lang = document.documentElement.lang || navigator.language || 'en-US'
    rec.continuous = false
    rec.interimResults = true
    let heard = ''
    let errored = false

    rec.onresult = (event) => {
      let interim = ''
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i]
        if (result.isFinal) heard += `${result[0].transcript} `
        else interim += result[0].transcript
      }
      setTranscript(`${heard}${interim}`.trim())
    }
    rec.onerror = (event) => {
      errored = true
      const kind: ListenError = event.error === 'not-allowed' || event.error === 'service-not-allowed' ? 'not-allowed' : event.error === 'no-speech' ? 'no-speech' : 'other'
      errorRef.current?.(kind)
    }
    rec.onend = () => {
      setListening(false)
      setTranscript('')
      recRef.current = null
      const text = heard.trim()
      if (text && !errored) finalRef.current(text)
    }

    recRef.current = rec
    setTranscript('')
    try {
      rec.start()
      setListening(true)
    } catch {
      setListening(false)
      errorRef.current?.('other')
    }
  }, [])

  useEffect(() => () => recRef.current?.abort(), [])

  return { listening, transcript, start, stop }
}

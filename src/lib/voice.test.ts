import { describe, expect, it } from 'vitest'
import { pickVoice, splitForSpeech, toSpeechText } from './voice'

const voice = (name: string, lang: string, localService = true) => ({ name, lang, localService }) as SpeechSynthesisVoice

describe('toSpeechText', () => {
  it('drops markdown symbols, links and code', () => {
    expect(toSpeechText('## Title\n- **bold** point\n[a link](https://x.com) and `code`')).toBe('Title bold point a link and code')
  })
  it('removes bare urls and emoji', () => {
    expect(toSpeechText('See https://example.com now 🎉')).toBe('See now')
  })
})

describe('splitForSpeech', () => {
  it('keeps short text in one piece', () => {
    expect(splitForSpeech('Hello there. How are you?')).toEqual(['Hello there. How are you?'])
  })
  it('splits long text at sentence ends', () => {
    const sentence = 'This is a fairly long sentence that goes on for a while. '
    const chunks = splitForSpeech(sentence.repeat(10), 120)
    expect(chunks.length).toBeGreaterThan(3)
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(180)
  })
  it('breaks a single huge run-on', () => {
    expect(splitForSpeech('word '.repeat(300), 100).length).toBeGreaterThan(5)
  })
})

describe('pickVoice', () => {
  it('prefers a voice in the same language', () => {
    const picked = pickVoice([voice('Hans', 'de-DE'), voice('Plain', 'en-GB'), voice('Samantha', 'en-US')], 'en-US')
    expect(picked?.name).toBe('Samantha')
  })
  it('falls back to any voice and handles none', () => {
    expect(pickVoice([voice('Hans', 'de-DE')], 'ur-PK')?.name).toBe('Hans')
    expect(pickVoice([], 'en-US')).toBeNull()
  })
})

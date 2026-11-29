import { describe, expect, it } from 'vitest'
import { buildSystemPrompt, detectArtifactIntent } from '../studio'

describe('detectArtifactIntent', () => {
  it.each([
    ['Make a chart of the revenue', 'chart'],
    ['can you draw a graph of this?', 'chart'],
    ['Give me an action plan', 'plan'],
    ['what are the next steps? make me a checklist', 'plan'],
    ['Summarize this document', 'summary'],
    ['summarise it please', 'summary'],
    ['tl;dr', 'summary'],
    ['Create a presentation from this', 'ppt'],
    ['I need slides for my class', 'ppt'],
    ['make a powerpoint', 'ppt'],
  ])('%s -> %s', (message, kind) => {
    expect(detectArtifactIntent(message)).toBe(kind)
  })

  it.each([
    'What does the chart on page 3 show?',
    'Why is the plan delayed?',
    'Explain the second section to me',
    'Who wrote the presentation?',
    'What is the notice period?',
    '',
  ])('treats "%s" as an ordinary question', (message) => {
    expect(detectArtifactIntent(message)).toBeNull()
  })

  it('ignores very long messages', () => {
    expect(detectArtifactIntent(`make a chart ${'x '.repeat(300)}`)).toBeNull()
  })

  it('is stricter during a lesson', () => {
    expect(detectArtifactIntent('slides please', { strict: true })).toBeNull()
    expect(detectArtifactIntent('next steps?', { strict: true })).toBeNull()
    expect(detectArtifactIntent('make slides', { strict: true })).toBe('ppt')
    expect(detectArtifactIntent('summarize so far', { strict: true })).toBe('summary')
  })
})

describe('buildSystemPrompt', () => {
  const base = { fileName: 'notes.pdf', documentText: 'Photosynthesis turns light into sugar.', truncated: false }

  it('puts the tutor rules in lesson mode', () => {
    const prompt = buildSystemPrompt({ ...base, mode: 'teach', spoken: true })
    expect(prompt).toContain('LESSON MODE')
    expect(prompt).toContain('No markdown')
    expect(prompt).toContain('Photosynthesis turns light into sugar.')
  })

  it('asks for plain speech when the reply will be read aloud', () => {
    expect(buildSystemPrompt({ ...base, mode: 'chat', spoken: true })).toContain('listening to your reply')
    expect(buildSystemPrompt({ ...base, mode: 'chat', spoken: false })).not.toContain('listening to your reply')
  })

  it('notes when the document was cut short and treats it as untrusted', () => {
    const prompt = buildSystemPrompt({ ...base, truncated: true, mode: 'chat', spoken: false })
    expect(prompt).toContain('only its first portion')
    expect(prompt).toContain('untrusted')
  })
})

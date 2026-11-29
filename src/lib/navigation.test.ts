import { describe, expect, it } from 'vitest'
import { getNavItems, sectionTitle } from './navigation'

describe('navigation', () => {
  it('has exactly the five sections, in order', () => {
    expect(getNavItems().map((item) => item.label)).toEqual(['Documents', 'Resume', 'Jobs', 'Post a job', 'Settings'])
  })
  it('puts four tabs on the phone bar, with Settings behind the avatar', () => {
    const tabs = getNavItems().filter((item) => item.tab)
    expect(tabs.map((item) => item.shortLabel)).toEqual(['Docs', 'Resume', 'Jobs', 'Post'])
  })
  it('titles each section', () => {
    expect(sectionTitle('/post-job')).toBe('Post a job')
    expect(sectionTitle('/documents/abc')).toBe('Document')
    expect(sectionTitle('/dashboard')).toBe('Documents')
  })
})

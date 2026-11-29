import { describe, expect, it } from 'vitest'
import { JobPostingError, employerRowToFeedJob, safeApplyUrl, validateJobPosting, type EmployerJobRow } from '../employerJobs'
import { rankJobs } from '../jobMatching'

const valid = {
  company: '  CODNET  ',
  title: 'Backend Engineer',
  location: 'Lahore',
  remote: true,
  jobType: 'contract',
  description: 'We build cloud and backend systems for clients. You will own APIs end to end.',
  applyUrl: 'https://codnet.example/careers/backend',
  skills: 'TypeScript, Node.js, typescript, PostgreSQL',
  salary: '$2k/mo',
}

describe('safeApplyUrl', () => {
  it('accepts https links and mailto addresses', () => {
    expect(safeApplyUrl('https://example.com/jobs/1')).toBe('https://example.com/jobs/1')
    expect(safeApplyUrl('mailto:hr@example.com?subject=x')).toBe('mailto:hr@example.com')
  })
  it.each(['javascript:alert(1)', 'http://example.com', 'data:text/html,hi', 'https://user:pw@example.com', 'https://localhost/x', 'ftp://x.com', 'mailto:nope', '', 42])(
    'rejects %s',
    (value) => {
      expect(safeApplyUrl(value)).toBeNull()
    },
  )
})

describe('validateJobPosting', () => {
  it('cleans and normalises a good posting', () => {
    const job = validateJobPosting(valid)
    expect(job.company).toBe('CODNET')
    expect(job.jobType).toBe('contract')
    expect(job.skills).toEqual(['TypeScript', 'Node.js', 'PostgreSQL'])
    expect(job.remote).toBe(true)
  })
  it('falls back to full-time for an unknown type', () => {
    expect(validateJobPosting({ ...valid, jobType: 'wizard' }).jobType).toBe('full-time')
  })
  it('strips control characters and caps lengths', () => {
    const job = validateJobPosting({ ...valid, title: `Dev\u0000 ${'x'.repeat(500)}` })
    expect(job.title.length).toBeLessThanOrEqual(120)
    expect(job.title).not.toContain('\u0000')
  })
  it.each([
    [{ ...valid, company: '' }, 'company'],
    [{ ...valid, title: '   ' }, 'title'],
    [{ ...valid, description: 'too short' }, 'Describe'],
    [{ ...valid, applyUrl: 'javascript:alert(1)' }, 'apply link'],
  ])('refuses a bad posting (%#)', (input, fragment) => {
    expect(() => validateJobPosting(input)).toThrow(JobPostingError)
    expect(() => validateJobPosting(input)).toThrow(new RegExp(fragment, 'i'))
  })
  it('refuses a non-object body', () => {
    expect(() => validateJobPosting(null)).toThrow(JobPostingError)
  })
})

describe('Clario postings in job matching', () => {
  const row: EmployerJobRow = {
    id: '11111111-1111-4111-8111-111111111111',
    user_id: '22222222-2222-4222-8222-222222222222',
    company: 'CODNET',
    title: 'Backend Engineer',
    location: '',
    remote: true,
    job_type: 'full-time',
    description: 'Build APIs with TypeScript and PostgreSQL.',
    apply_url: 'https://codnet.example/apply',
    skills: ['TypeScript', 'PostgreSQL'],
    salary: '',
    status: 'active',
    created_at: new Date().toISOString(),
  }

  it('maps to a ranked job tagged as posted on Clario', () => {
    const job = employerRowToFeedJob(row)
    expect(job.source).toBe('clario')
    expect(job.location).toBe('Remote')
    const [match] = rankJobs([job], { titles: ['Backend Engineer'], skills: ['TypeScript', 'PostgreSQL'], level: 'mid' })
    expect(match.source).toBe('clario')
    expect(match.url).toBe('https://codnet.example/apply')
    expect(match.matchedSkills).toContain('TypeScript')
  })
})

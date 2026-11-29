import type { FeedJob } from './jobSources.js'

// Jobs that companies post on Clario. Everything a poster types is untrusted:
// it is validated here, stored as plain text, and shown to job seekers as text
// (never as HTML).

export const JOB_TYPES = ['full-time', 'part-time', 'contract', 'internship'] as const
export type EmployerJobType = (typeof JOB_TYPES)[number]

export const EMPLOYER_JOB_LIMITS = {
  company: 120,
  title: 120,
  location: 120,
  description: 6000,
  applyUrl: 500,
  salary: 80,
  skill: 40,
  maxSkills: 12,
  /** Open postings one account may have at a time. */
  maxActivePerUser: 20,
} as const

export type EmployerJobInput = {
  company: string
  title: string
  location: string
  remote: boolean
  jobType: EmployerJobType
  description: string
  applyUrl: string
  skills: string[]
  salary: string
}

export type EmployerJobRow = {
  id: string
  user_id: string
  company: string
  title: string
  location: string
  remote: boolean
  job_type: EmployerJobType
  description: string
  apply_url: string
  skills: string[]
  salary: string
  status: 'active' | 'closed'
  created_at: string
}

export type EmployerJob = {
  id: string
  company: string
  title: string
  location: string
  remote: boolean
  jobType: EmployerJobType
  description: string
  applyUrl: string
  skills: string[]
  salary: string
  status: 'active' | 'closed'
  createdAt: string
}

export const EMPLOYER_JOB_COLUMNS =
  'id, user_id, company, title, location, remote, job_type, description, apply_url, skills, salary, status, created_at'

export class JobPostingError extends Error {}

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g

function oneLine(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(CONTROL_CHARS, '').replace(/\s+/g, ' ').trim().slice(0, max) : ''
}

/** Keeps paragraph breaks but drops control characters and runs of blank lines. */
function multiLine(value: unknown, max: number): string {
  if (typeof value !== 'string') return ''
  return value
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL_CHARS, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max)
}

/** An https link, or a mailto: address. Anything else (javascript:, data:, http:) is refused. */
export function safeApplyUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const text = raw.trim()
  if (!text || text.length > EMPLOYER_JOB_LIMITS.applyUrl) return null

  if (/^mailto:/i.test(text)) {
    const address = text.slice('mailto:'.length).split('?')[0]
    return /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(address) ? `mailto:${address}` : null
  }

  let parsed: URL
  try {
    parsed = new URL(text)
  } catch {
    return null
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null
  if (!parsed.hostname.includes('.')) return null
  return parsed.toString()
}

function parseSkills(value: unknown): string[] {
  const list = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : []
  const seen = new Set<string>()
  const out: string[] = []
  for (const entry of list) {
    const skill = oneLine(entry, EMPLOYER_JOB_LIMITS.skill)
    const key = skill.toLowerCase()
    if (!skill || seen.has(key)) continue
    seen.add(key)
    out.push(skill)
    if (out.length >= EMPLOYER_JOB_LIMITS.maxSkills) break
  }
  return out
}

/** Checks what a company typed into the "Post a job" form. Throws JobPostingError with a message fit to show. */
export function validateJobPosting(value: unknown): EmployerJobInput {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>

  const company = oneLine(v.company, EMPLOYER_JOB_LIMITS.company)
  if (!company) throw new JobPostingError('Enter the company name.')
  const title = oneLine(v.title, EMPLOYER_JOB_LIMITS.title)
  if (!title) throw new JobPostingError('Enter the job title.')

  const description = multiLine(v.description, EMPLOYER_JOB_LIMITS.description)
  if (description.length < 30) throw new JobPostingError('Describe the role in at least a couple of sentences.')

  const applyUrl = safeApplyUrl(v.applyUrl)
  if (!applyUrl) throw new JobPostingError('Add an apply link that starts with https:// (or a mailto: address).')

  const jobType = typeof v.jobType === 'string' && (JOB_TYPES as readonly string[]).includes(v.jobType) ? (v.jobType as EmployerJobType) : 'full-time'

  return {
    company,
    title,
    location: oneLine(v.location, EMPLOYER_JOB_LIMITS.location),
    remote: v.remote === true,
    jobType,
    description,
    applyUrl,
    skills: parseSkills(v.skills),
    salary: oneLine(v.salary, EMPLOYER_JOB_LIMITS.salary),
  }
}

export function toEmployerJob(row: EmployerJobRow): EmployerJob {
  return {
    id: row.id,
    company: row.company,
    title: row.title,
    location: row.location,
    remote: row.remote,
    jobType: row.job_type,
    description: row.description,
    applyUrl: row.apply_url,
    skills: row.skills ?? [],
    salary: row.salary,
    status: row.status,
    createdAt: row.created_at,
  }
}

/** A posting in the shape the job matcher ranks, next to the jobs from outside boards. */
export function employerRowToFeedJob(row: EmployerJobRow): FeedJob {
  return {
    id: `clario:${row.id}`,
    source: 'clario',
    title: row.title,
    company: row.company,
    location: row.location || (row.remote ? 'Remote' : ''),
    remote: row.remote,
    url: row.apply_url,
    tags: [...(row.skills ?? []), row.job_type],
    postedAt: row.created_at,
    salary: row.salary || null,
    text: row.description.slice(0, 2000),
  }
}

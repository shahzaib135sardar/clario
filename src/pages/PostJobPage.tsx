import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import { Building2, Loader2, MapPin, Trash2 } from 'lucide-react'
import { PageHero } from '../components/PageHero'
import { EmptyState } from '../components/EmptyState'
import { SkeletonList } from '../components/Skeleton'
import {
  listMyJobPostings,
  publishJobPosting,
  removeJobPosting,
  setJobPostingStatus,
  type EmployerJob,
  type EmployerJobInput,
  type JobType,
} from '../lib/api'

const JOB_TYPE_LABELS: Record<JobType, string> = {
  'full-time': 'Full-time',
  'part-time': 'Part-time',
  contract: 'Contract',
  internship: 'Internship',
}

const EMPTY_FORM: EmployerJobInput = {
  company: '',
  title: '',
  location: '',
  remote: false,
  jobType: 'full-time',
  description: '',
  applyUrl: '',
  skills: '',
  salary: '',
}

export function PostJobPage({ showNotice }: { showNotice: (message: string) => void }) {
  const [form, setForm] = useState<EmployerJobInput>(EMPTY_FORM)
  const [publishing, setPublishing] = useState(false)
  const [error, setError] = useState('')
  const [jobs, setJobs] = useState<EmployerJob[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const load = useCallback(() => {
    setLoading(true)
    listMyJobPostings()
      .then(({ jobs: fetched }) => {
        setJobs(fetched)
        setLoadError('')
      })
      .catch((err: unknown) => setLoadError(err instanceof Error ? err.message : 'Could not load your postings.'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(load, [load])

  const set = <K extends keyof EmployerJobInput>(key: K, value: EmployerJobInput[K]) => setForm((current) => ({ ...current, [key]: value }))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (publishing) return
    setPublishing(true)
    setError('')
    try {
      const { job } = await publishJobPosting(form)
      setJobs((current) => [job, ...current])
      setForm((current) => ({ ...EMPTY_FORM, company: current.company }))
      showNotice('Your job is live on Clario.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish this job.')
    } finally {
      setPublishing(false)
    }
  }

  async function toggle(job: EmployerJob) {
    try {
      const { job: updated } = await setJobPostingStatus(job.id, job.status === 'active' ? 'closed' : 'active')
      setJobs((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)))
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Could not update this job.')
    }
  }

  async function remove(job: EmployerJob) {
    if (!window.confirm(`Delete "${job.title}"? This cannot be undone.`)) return
    try {
      await removeJobPosting(job.id)
      setJobs((current) => current.filter((entry) => entry.id !== job.id))
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Could not delete this job.')
    }
  }

  return <motion.div className="post-page" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
    <PageHero eyebrow="FOR COMPANIES" title="Post a job" icon={Building2} description="Hiring? Publish a role and Clario shows it to job seekers whose resumes fit, marked as posted on Clario." />

    <div className="post-grid">
      <form className="post-form" onSubmit={(event) => void submit(event)}>
        <div className="form-row">
          <label className="resume-field"><span>Company</span><input required maxLength={120} value={form.company} onChange={(event) => set('company', event.target.value)} autoComplete="organization" /></label>
          <label className="resume-field"><span>Job title</span><input required maxLength={120} value={form.title} onChange={(event) => set('title', event.target.value)} placeholder="e.g. Backend Engineer" /></label>
        </div>
        <div className="form-row">
          <label className="resume-field"><span>Location</span><input maxLength={120} value={form.location} onChange={(event) => set('location', event.target.value)} placeholder="City, country" /></label>
          <label className="resume-field"><span>Job type</span>
            <select value={form.jobType} onChange={(event) => set('jobType', event.target.value as JobType)}>
              {Object.entries(JOB_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
        <label className="check-field"><input type="checkbox" checked={form.remote} onChange={(event) => set('remote', event.target.checked)} /> <span>This role can be done remotely</span></label>
        <label className="resume-field"><span>Apply link</span><input required type="url" inputMode="url" maxLength={500} value={form.applyUrl} onChange={(event) => set('applyUrl', event.target.value)} placeholder="https://yourcompany.com/careers/backend" /></label>
        <label className="resume-field"><span>Description</span><textarea required rows={8} maxLength={6000} value={form.description} onChange={(event) => set('description', event.target.value)} placeholder="What the role involves, what you are looking for, and how to apply." /></label>
        <div className="form-row">
          <label className="resume-field"><span>Skills <small>(optional, comma separated)</small></span><input maxLength={400} value={form.skills} onChange={(event) => set('skills', event.target.value)} placeholder="TypeScript, Node.js, PostgreSQL" /></label>
          <label className="resume-field"><span>Pay <small>(optional)</small></span><input maxLength={80} value={form.salary} onChange={(event) => set('salary', event.target.value)} placeholder="e.g. $2,000 / month" /></label>
        </div>
        {error && <div className="upload-error" role="alert">{error}</div>}
        <button className="button button-dark button-wide" type="submit" disabled={publishing}>{publishing && <Loader2 size={16} className="spin" />} {publishing ? 'Publishing...' : 'Publish job'}</button>
        <p className="resume-disclaimer">Candidates apply through your link, so Clario never collects applications or resumes on your behalf. You can close a job at any time.</p>
      </form>

      <section className="post-list" aria-label="Your postings">
        <h2>Your postings</h2>
        {loading && <SkeletonList count={2} variant="card" />}
        {!loading && loadError && <div className="empty-search">{loadError} <button className="text-link" onClick={load}>Try again</button></div>}
        {!loading && !loadError && jobs.length === 0 && <EmptyState icon={Building2} title="No jobs posted yet">Jobs you publish appear here, and in the ranked lists of matching job seekers.</EmptyState>}
        {!loading && jobs.length > 0 && <ul className="job-list">
          {jobs.map((job) => <li key={job.id} className={`job-card ${job.status === 'closed' ? 'job-closed' : ''}`}>
            <div className="job-main">
              <h3>{job.title}</h3>
              <p className="job-meta">{job.company} · {JOB_TYPE_LABELS[job.jobType]}{(job.location || job.remote) && <span className="job-location"><MapPin size={11} /> {[job.location, job.remote ? 'Remote' : ''].filter(Boolean).join(' · ')}</span>}</p>
              <p className="job-source">{job.status === 'active' ? 'Live on Clario' : 'Closed'} · posted {new Date(job.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</p>
            </div>
            <div className="job-side job-actions">
              <button className="button button-outline button-small" onClick={() => void toggle(job)}>{job.status === 'active' ? 'Close' : 'Reopen'}</button>
              <button className="icon-button" aria-label={`Delete ${job.title}`} onClick={() => void remove(job)}><Trash2 size={15} /></button>
            </div>
          </li>)}
        </ul>}
      </section>
    </div>
  </motion.div>
}

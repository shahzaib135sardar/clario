import {
  withErrorHandling,
  readJsonBody,
  requireMethod,
  sendError,
  sendJson,
  BadRequestError,
  type ApiRequest,
  type ApiResponse,
} from '../_lib/http.js'
import { requireAuth, requireRateLimit } from '../_lib/guard.js'
import { beginIdempotent } from '../_lib/idempotency.js'
import { RATE_LIMITS } from '../_lib/rateLimit.js'
import {
  EMPLOYER_JOB_COLUMNS,
  EMPLOYER_JOB_LIMITS,
  JobPostingError,
  toEmployerJob,
  validateJobPosting,
  type EmployerJobRow,
} from '../_lib/employerJobs.js'

// GET  /api/employer-jobs  -> the signed-in user's own postings
// POST /api/employer-jobs  -> publish a new posting

async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!requireMethod(req, res, ['GET', 'POST'])) return

  const authed = await requireAuth(req, res)
  if (!authed) return
  const { client, user } = authed

  if (req.method === 'GET') {
    if (!(await requireRateLimit(res, RATE_LIMITS.employerJobListPerUser, user.id))) return
    const { data, error } = await client
      .from('employer_jobs')
      .select(EMPLOYER_JOB_COLUMNS)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(100)
    if (error) {
      console.error('employer-jobs:list', error)
      sendError(res, 500, 'Could not load your postings.')
      return
    }
    sendJson(res, 200, { jobs: (data as EmployerJobRow[]).map(toEmployerJob) })
    return
  }

  if (!(await beginIdempotent(req, res, user.id))) return
  if (!(await requireRateLimit(res, RATE_LIMITS.employerJobCreatePerUser, user.id))) return

  let input
  try {
    input = validateJobPosting(await readJsonBody(req))
  } catch (error) {
    sendError(res, 400, error instanceof JobPostingError || error instanceof BadRequestError ? error.message : 'Invalid request body.')
    return
  }

  const { count, error: countError } = await client
    .from('employer_jobs')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .eq('status', 'active')
  if (countError) {
    console.error('employer-jobs:count', countError)
    sendError(res, 500, 'Could not publish this job.')
    return
  }
  if ((count ?? 0) >= EMPLOYER_JOB_LIMITS.maxActivePerUser) {
    sendError(res, 409, `You can have up to ${EMPLOYER_JOB_LIMITS.maxActivePerUser} open jobs at once. Close one to post another.`)
    return
  }

  const { data, error } = await client
    .from('employer_jobs')
    .insert({
      user_id: user.id,
      company: input.company,
      title: input.title,
      location: input.location,
      remote: input.remote,
      job_type: input.jobType,
      description: input.description,
      apply_url: input.applyUrl,
      skills: input.skills,
      salary: input.salary,
    })
    .select(EMPLOYER_JOB_COLUMNS)
    .single()

  if (error || !data) {
    console.error('employer-jobs:insert', error)
    sendError(res, 500, 'Could not publish this job.')
    return
  }
  sendJson(res, 201, { job: toEmployerJob(data as EmployerJobRow) })
}

export default withErrorHandling(handler)

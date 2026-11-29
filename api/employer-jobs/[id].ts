import {
  withErrorHandling,
  getPathSegments,
  readJsonBody,
  requireMethod,
  sendError,
  sendJson,
  BadRequestError,
  type ApiRequest,
  type ApiResponse,
} from '../_lib/http.js'
import { requireAuth, requireRateLimit } from '../_lib/guard.js'
import { RATE_LIMITS } from '../_lib/rateLimit.js'
import { isUuid } from '../_lib/validation.js'
import { EMPLOYER_JOB_COLUMNS, EMPLOYER_JOB_LIMITS, toEmployerJob, type EmployerJobRow } from '../_lib/employerJobs.js'

// PATCH  /api/employer-jobs/:id  { status: 'active' | 'closed' }  -> close or reopen
// DELETE /api/employer-jobs/:id                                   -> remove

function getJobId(req: ApiRequest): string | null {
  const segments = getPathSegments(req)
  const index = segments.indexOf('employer-jobs')
  return (index >= 0 ? segments[index + 1] : undefined) ?? null
}

async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!requireMethod(req, res, ['PATCH', 'DELETE'])) return

  const jobId = getJobId(req)
  if (!jobId || !isUuid(jobId)) {
    sendError(res, 400, 'Invalid job id.')
    return
  }

  const authed = await requireAuth(req, res)
  if (!authed) return
  const { client, user } = authed
  if (!(await requireRateLimit(res, RATE_LIMITS.employerJobChangePerUser, user.id))) return

  if (req.method === 'DELETE') {
    const { error, count } = await client.from('employer_jobs').delete({ count: 'exact' }).eq('id', jobId).eq('user_id', user.id)
    if (error) {
      console.error('employer-jobs:delete', error)
      sendError(res, 500, 'Could not remove this job.')
      return
    }
    if (!count) {
      sendError(res, 404, 'Job not found.')
      return
    }
    sendJson(res, 200, { ok: true })
    return
  }

  let status: unknown
  try {
    status = ((await readJsonBody(req)) as Record<string, unknown> | null)?.status
  } catch (error) {
    sendError(res, 400, error instanceof BadRequestError ? error.message : 'Invalid request body.')
    return
  }
  if (status !== 'active' && status !== 'closed') {
    sendError(res, 400, 'Status must be "active" or "closed".')
    return
  }

  if (status === 'active') {
    const { count } = await client
      .from('employer_jobs')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('status', 'active')
    if ((count ?? 0) >= EMPLOYER_JOB_LIMITS.maxActivePerUser) {
      sendError(res, 409, `You can have up to ${EMPLOYER_JOB_LIMITS.maxActivePerUser} open jobs at once.`)
      return
    }
  }

  const { data, error } = await client
    .from('employer_jobs')
    .update({ status })
    .eq('id', jobId)
    .eq('user_id', user.id)
    .select(EMPLOYER_JOB_COLUMNS)
    .maybeSingle()
  if (error) {
    console.error('employer-jobs:update', error)
    sendError(res, 500, 'Could not update this job.')
    return
  }
  if (!data) {
    sendError(res, 404, 'Job not found.')
    return
  }
  sendJson(res, 200, { job: toEmployerJob(data as EmployerJobRow) })
}

export default withErrorHandling(handler)

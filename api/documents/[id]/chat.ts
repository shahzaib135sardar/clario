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
} from '../../_lib/http.js'
import { requireAuth, requireRateLimit } from '../../_lib/guard.js'
import { beginIdempotent } from '../../_lib/idempotency.js'
import { RATE_LIMITS } from '../../_lib/rateLimit.js'
import { isNonEmptyString, isUuid } from '../../_lib/validation.js'
import { loadReadyDocumentWithText, truncateForContext } from '../../_lib/documentContext.js'
import { completeChat, type ChatTurn } from '../../_lib/aiProvider.js'
import { completeExternalChat } from '../../_lib/externalChatbot.js'
import { getChatProvider } from '../../_lib/env.js'
import {
  artifactIntro,
  buildSystemPrompt,
  detectArtifactIntent,
  generateArtifact,
  loadArtifactsById,
  StudioError,
  type ChatArtifact,
  type ChatMode,
} from '../../_lib/studio.js'

const MESSAGE_MAX_LENGTH = 4000
const HISTORY_TURN_LIMIT = 20 // most recent turns included as prompt context

type ChatMessageRow = {
  id: string
  role: 'user' | 'assistant'
  content: string
  created_at: string
  artifact_id?: string | null
}

type ChatMessageOut = Omit<ChatMessageRow, 'artifact_id'> & { artifact: ChatArtifact | null }

const MESSAGE_COLUMNS = 'id, role, content, created_at, artifact_id'

function toOut(row: ChatMessageRow, artifacts: Map<string, ChatArtifact>): ChatMessageOut {
  const { artifact_id: artifactId, ...rest } = row
  return { ...rest, artifact: artifactId ? (artifacts.get(artifactId) ?? null) : null }
}

function getDocumentId(req: ApiRequest): string | null {
  const segments = getPathSegments(req)
  const index = segments.indexOf('documents')
  const id = index >= 0 ? segments[index + 1] : undefined
  return id ?? null
}

async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!requireMethod(req, res, ['GET', 'POST'])) return

  const documentId = getDocumentId(req)
  if (!documentId || !isUuid(documentId)) {
    sendError(res, 400, 'Invalid document id.')
    return
  }

  const authed = await requireAuth(req, res)
  if (!authed) return
  const { client, user } = authed
  if (req.method === 'POST' && !(await beginIdempotent(req, res, user.id))) return

  if (req.method === 'GET') {
    if (!(await requireRateLimit(res, RATE_LIMITS.chatListPerUser, user.id))) return

    const doc = await loadReadyDocumentWithText(client, res, user.id, documentId)
    if (!doc) return

    const { data, error } = await client
      .from('chat_messages')
      .select(MESSAGE_COLUMNS)
      .eq('document_id', documentId)
      .order('created_at', { ascending: true })
      .limit(500)

    if (error) {
      console.error('chat:list', error)
      sendError(res, 500, 'Could not load this conversation.')
      return
    }

    const rows = data as ChatMessageRow[]
    const artifacts = await loadArtifactsById(
      client,
      rows.map((row) => row.artifact_id).filter((id): id is string => Boolean(id)),
      doc.file_name,
    )
    sendJson(res, 200, { messages: rows.map((row) => toOut(row, artifacts)) })
    return
  }

  // POST — send a message and get a grounded reply.
  if (!(await requireRateLimit(res, RATE_LIMITS.chatSendPerUser, user.id))) return

  const doc = await loadReadyDocumentWithText(client, res, user.id, documentId)
  if (!doc) return

  let body: unknown
  try {
    body = await readJsonBody(req)
  } catch (error) {
    sendError(res, 400, error instanceof BadRequestError ? error.message : 'Invalid request body.')
    return
  }

  const { message, mode: rawMode, spoken: rawSpoken } = body as Record<string, unknown>
  const mode: ChatMode = rawMode === 'teach' ? 'teach' : 'chat'
  const spoken = rawSpoken === true
  if (!isNonEmptyString(message, MESSAGE_MAX_LENGTH)) {
    sendError(res, 400, `Enter a message up to ${MESSAGE_MAX_LENGTH} characters.`)
    return
  }
  const userMessage = message.trim()

  const { data: priorRows, error: historyError } = await client
    .from('chat_messages')
    .select(MESSAGE_COLUMNS)
    .eq('document_id', documentId)
    .order('created_at', { ascending: false })
    .limit(HISTORY_TURN_LIMIT)

  if (historyError) {
    console.error('chat:history', historyError)
    sendError(res, 500, 'Could not load this conversation.')
    return
  }
  const priorHistory = (priorRows as ChatMessageRow[]).reverse()

  const { data: insertedUserRow, error: insertUserError } = await client
    .from('chat_messages')
    .insert({ document_id: documentId, user_id: user.id, role: 'user', content: userMessage })
    .select(MESSAGE_COLUMNS)
    .single()

  if (insertUserError || !insertedUserRow) {
    console.error('chat:insert-user', insertUserError)
    sendError(res, 500, 'Could not send this message.')
    return
  }

  // If they asked for a summary, chart, plan or slides, make it right here in the chat.
  // A lesson in progress is never interrupted by a stray keyword: only an explicit
  // "make/create/generate ..." request counts while teaching.
  const wanted = detectArtifactIntent(userMessage, { strict: mode === 'teach' })
  if (wanted) {
    let artifact: ChatArtifact | null = null
    let failure = ''
    try {
      artifact = await generateArtifact(client, user.id, doc, wanted)
    } catch (error) {
      failure = error instanceof StudioError ? error.message : 'Could not make that right now.'
    }
    const text = artifact ? artifactIntro(wanted) : failure
    const { data: row, error: rowError } = await client
      .from('chat_messages')
      .insert({
        document_id: documentId,
        user_id: user.id,
        role: 'assistant',
        content: text,
        ...(artifact ? { artifact_id: artifact.id } : {}),
      })
      .select(MESSAGE_COLUMNS)
      .single()
    if (rowError || !row) {
      console.error('chat:insert-artifact-reply', rowError)
      sendJson(res, 200, { userMessage: toOut(insertedUserRow as ChatMessageRow, new Map()), assistantMessage: null, error: failure || 'It was made, but the reply could not be saved.' })
      return
    }
    const map = new Map<string, ChatArtifact>()
    if (artifact) map.set(artifact.id, artifact)
    sendJson(res, 200, { userMessage: toOut(insertedUserRow as ChatMessageRow, map), assistantMessage: toOut(row as ChatMessageRow, map) })
    return
  }

  const { text: documentText, truncated } = truncateForContext(doc.extracted_text)
  const systemPrompt = buildSystemPrompt({ fileName: doc.file_name, documentText, truncated, mode, spoken })
  const history: ChatTurn[] = [
    ...priorHistory.map((row) => ({ role: row.role, content: row.content })),
    { role: 'user' as const, content: userMessage },
  ]

  let reply: string
  try {
    reply =
      getChatProvider() === 'external'
        ? await completeExternalChat(systemPrompt, history.slice(0, -1), userMessage)
        : await completeChat(systemPrompt, history)
  } catch (error) {
    console.error('chat:provider', error)
    // The user's message is already saved — only the reply failed — so the
    // conversation isn't lost and they can simply try again.
    sendJson(res, 200, {
      userMessage: toOut(insertedUserRow as ChatMessageRow, new Map()),
      assistantMessage: null,
      error: error instanceof Error ? error.message : 'The assistant could not reply. Please try again.',
    })
    return
  }

  const { data: insertedAssistantRow, error: insertAssistantError } = await client
    .from('chat_messages')
    .insert({ document_id: documentId, user_id: user.id, role: 'assistant', content: reply })
    .select(MESSAGE_COLUMNS)
    .single()

  if (insertAssistantError || !insertedAssistantRow) {
    console.error('chat:insert-assistant', insertAssistantError)
    sendJson(res, 200, {
      userMessage: toOut(insertedUserRow as ChatMessageRow, new Map()),
      assistantMessage: null,
      error: 'The assistant replied, but the reply could not be saved.',
    })
    return
  }

  sendJson(res, 200, {
    userMessage: toOut(insertedUserRow as ChatMessageRow, new Map()),
    assistantMessage: toOut(insertedAssistantRow as ChatMessageRow, new Map()),
  })
}

export default withErrorHandling(handler)

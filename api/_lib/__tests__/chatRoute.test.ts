/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const DOC_ID = '33333333-3333-4333-8333-333333333333'
const inserted: Record<string, unknown>[] = []
const completeChat = vi.fn(async () => 'Photosynthesis is how plants make food.')
const generateArtifact = vi.fn()

vi.mock('../guard', () => ({
  requireAuth: async () => ({ user: { id: 'u1' }, client: fakeClient() }),
  requireRateLimit: async () => true,
}))
vi.mock('../idempotency', () => ({ beginIdempotent: async () => true }))
vi.mock('../documentContext', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  loadReadyDocumentWithText: async () => ({ id: DOC_ID, file_name: 'notes.pdf', file_type: 'application/pdf', status: 'ready', extracted_text: 'Plants use light.' }),
}))
vi.mock('../aiProvider', () => ({ completeChat: (...args: unknown[]) => completeChat(...(args as [])) }))
vi.mock('../studio', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateArtifact: (...args: unknown[]) => generateArtifact(...args),
  loadArtifactsById: async () => new Map(),
}))

function fakeClient() {
  return {
    from: () => ({
      select: () => ({ eq: () => ({ order: () => ({ limit: async () => ({ data: [], error: null }) }) }) }),
      insert: (row: Record<string, unknown>) => {
        inserted.push(row)
        return {
          select: () => ({
            single: async () => ({ data: { id: `m${inserted.length}`, created_at: '2026-11-29T00:00:00Z', artifact_id: null, ...row }, error: null }),
          }),
        }
      },
    }),
  }
}

let server: Server
let base = ''

beforeAll(async () => {
  const { default: handler } = await import('../../documents/[id]/chat')
  server = createServer((req, res) => void handler(req, res))
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())))
beforeEach(() => {
  inserted.length = 0
  completeChat.mockClear()
  generateArtifact.mockReset()
})

function post(body: unknown) {
  return fetch(`${base}/api/documents/${DOC_ID}/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
}

describe('POST /api/documents/:id/chat', () => {
  it('answers an ordinary question in conversation', async () => {
    const response = await post({ message: 'What is photosynthesis?' })
    const json = (await response.json()) as any
    expect(response.status).toBe(200)
    expect(json.assistantMessage.content).toContain('plants')
    expect(json.assistantMessage.artifact).toBeNull()
    expect(generateArtifact).not.toHaveBeenCalled()
  })

  it('uses the lesson prompt and the spoken hint when asked', async () => {
    await post({ message: 'Teach me', mode: 'teach', spoken: true })
    const calls = completeChat.mock.calls as unknown as [string][]
    expect(calls[0][0]).toContain('LESSON MODE')
  })

  it('makes a chart only when the person asks for one', async () => {
    generateArtifact.mockResolvedValue({ id: 'a1', kind: 'chart', content: { title: 'Mix' }, createdAt: '2026-11-29T00:00:00Z' })
    const response = await post({ message: 'Make a chart of the main topics' })
    const json = (await response.json()) as any
    expect(generateArtifact).toHaveBeenCalledTimes(1)
    expect(generateArtifact.mock.calls[0][3]).toBe('chart')
    expect(json.assistantMessage.artifact.kind).toBe('chart')
    expect(completeChat).not.toHaveBeenCalled()
    expect(inserted.some((row) => row.artifact_id === 'a1')).toBe(true)
  })

  it('reports a failed generation as a reply, not an error page', async () => {
    const { StudioError } = await import('../studio')
    generateArtifact.mockRejectedValue(new StudioError('You have made a lot of these in the last hour. Please try again a little later.'))
    const json = (await (await post({ message: 'create a presentation' })).json()) as any
    expect(json.assistantMessage.content).toContain('try again a little later')
    expect(json.assistantMessage.artifact).toBeNull()
  })

  it('rejects an empty message', async () => {
    expect((await post({ message: '   ' })).status).toBe(400)
  })
})

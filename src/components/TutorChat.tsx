import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { BookOpenCheck, Loader2, Mic, Send, Sparkles, Square, Volume2, VolumeX } from 'lucide-react'
import { listChatMessages, sendChatMessage, type ChatMessage } from '../lib/api'
import { canListen, canSpeak, useListener, useSpeaker, useVoicePrefs, type ListenError } from '../lib/voice'
import { ChatArtifactCard } from './ChatArtifacts'

// One conversation per document. Type or talk; ask for a lesson and Clario
// teaches the document out loud in short pieces; ask for a summary, chart,
// plan or slides and they appear right here.

const ASK_CHIPS = ['Summarize this', 'Make a chart', 'Make an action plan', 'Make slides']
const LESSON_CHIPS: { label: string; text: string }[] = [
  { label: 'Continue', text: 'Continue.' },
  { label: 'Say it simpler', text: 'Please explain that again, more simply.' },
  { label: 'Quiz me', text: 'Quiz me on what we have covered so far.' },
]

const LISTEN_ERRORS: Record<ListenError, string> = {
  'not-allowed': 'The microphone is blocked. Allow it in your browser settings, or type instead.',
  'no-speech': "I didn't hear anything. Tap the microphone and try again.",
  unsupported: "This browser can't listen. You can still type, and Clario can read replies aloud.",
  other: 'Voice input stopped working. Please try again or type instead.',
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

export function TutorChat({ documentId, title }: { documentId: string; title: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [lesson, setLesson] = useState(false)
  const [prefs, setPrefs] = useVoicePrefs()
  const bottomRef = useRef<HTMLDivElement>(null)
  const sendingRef = useRef(false)
  const lessonRef = useRef(false)
  lessonRef.current = lesson

  const { speak, stop: stopSpeaking, speaking } = useSpeaker(prefs.rate)
  const listenerSupported = canListen()
  const speechSupported = canSpeak()

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    listChatMessages(documentId)
      .then(({ messages: fetched }) => {
        if (!cancelled) setMessages(fetched)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load this conversation.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [documentId])

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' })
  }, [messages.length, sending])

  // The listener is declared before send() so hands-free mode can restart it; they refer to each other through a ref.
  const startListeningRef = useRef<() => void>(() => undefined)

  const send = useCallback(
    async (text: string, viaVoice = false) => {
      const message = text.trim()
      if (!message || sendingRef.current) return
      sendingRef.current = true
      stopSpeaking()
      setSending(true)
      setError('')
      const inLesson = lessonRef.current
      try {
        const result = await sendChatMessage(documentId, message, { mode: inLesson ? 'teach' : 'chat', spoken: viaVoice || inLesson })
        setMessages((current) => [...current, result.userMessage, ...(result.assistantMessage ? [result.assistantMessage] : [])])
        if (!result.assistantMessage) {
          setError(result.error ?? 'Clario could not reply. Please try again.')
        } else if (prefs.readAloud && (viaVoice || inLesson) && !result.assistantMessage.artifact) {
          setSending(false)
          sendingRef.current = false
          await speak(result.assistantMessage.content)
          if (prefs.handsFree && lessonRef.current) startListeningRef.current()
          return
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not send this message.')
      }
      setSending(false)
      sendingRef.current = false
    },
    [documentId, prefs.readAloud, prefs.handsFree, speak, stopSpeaking],
  )

  const listener = useListener(
    (text) => void send(text, true),
    (kind) => setError(LISTEN_ERRORS[kind]),
  )
  startListeningRef.current = listener.start

  function toggleMic() {
    if (listener.listening) {
      listener.stop()
      return
    }
    stopSpeaking()
    setError('')
    listener.start()
  }

  function startLesson() {
    setLesson(true)
    lessonRef.current = true
    void send(messages.length === 0 ? 'Teach me this document from the beginning.' : "Let's continue the lesson from where we left off.", prefs.readAloud)
  }

  function endLesson() {
    setLesson(false)
    lessonRef.current = false
    stopSpeaking()
    listener.stop()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft
    setDraft('')
    void send(text)
  }

  const busy = sending || speaking || listener.listening

  return <section className="chat-panel tutor-panel" aria-label="Clario tutor">
    <div className="panel-header">
      <div className="assistant-mark"><Sparkles size={16} /></div>
      <div><strong>Clario tutor</strong><small>{lesson ? 'Lesson in progress' : `Ask anything about ${title}`}</small></div>
      <div className="tutor-tools">
        {speechSupported && <button className={`icon-button ${prefs.readAloud ? '' : 'tool-off'}`} aria-pressed={prefs.readAloud} aria-label={prefs.readAloud ? 'Turn off reading aloud' : 'Turn on reading aloud'} title={prefs.readAloud ? 'Reading aloud is on' : 'Reading aloud is off'} onClick={() => { setPrefs({ readAloud: !prefs.readAloud }); if (prefs.readAloud) stopSpeaking() }}>{prefs.readAloud ? <Volume2 size={17} /> : <VolumeX size={17} />}</button>}
        {lesson
          ? <button className="button button-outline button-small" onClick={endLesson}>End lesson</button>
          : <button className="button button-dark button-small" disabled={loading || sending} onClick={startLesson}><BookOpenCheck size={15} /> Teach me</button>}
      </div>
    </div>

    <div className="messages tutor-messages" aria-live="polite">
      {loading && <div className="empty-search"><Loader2 size={16} className="spin" /> Loading conversation...</div>}
      {!loading && messages.length === 0 && <div className="tutor-welcome">
        <h3>Learn this document by talking to it.</h3>
        <p>Press <strong>Teach me</strong> and Clario explains it out loud, one piece at a time, and stops for your questions. Or just ask. You can type, or tap the microphone and speak.</p>
        {!listenerSupported && <p className="tutor-note">Voice input isn&apos;t available in this browser. Chrome on Android and Safari on iPhone work best. Typing always works.</p>}
      </div>}
      {!loading && messages.map((message) => <div className={`message message-${message.role}`} key={message.id}>
        <div className="message-avatar">{message.role === 'assistant' ? <Sparkles size={13} /> : 'You'.slice(0, 2)}</div>
        <div className="message-body">
          <span className="message-author">{message.role === 'assistant' ? 'Clario' : 'You'} <time>{formatTime(message.created_at)}</time>
            {message.role === 'assistant' && speechSupported && !message.artifact && <button className="listen-button" aria-label="Read this aloud" title="Read this aloud" onClick={() => { stopSpeaking(); void speak(message.content) }}><Volume2 size={13} /></button>}
          </span>
          <p className="message-text">{message.content}</p>
          {message.artifact && <ChatArtifactCard artifact={message.artifact} />}
        </div>
      </div>)}
      {sending && <div className="message message-assistant"><div className="message-avatar"><Sparkles size={13} /></div><div className="message-body"><span className="message-author">Clario</span><p className="typing-indicator"><Loader2 size={12} className="spin" /> Thinking...</p></div></div>}
      <div ref={bottomRef} />
    </div>

    {error && <div className="upload-error chat-inline-error" role="alert">{error}</div>}

    <div className="chip-row" aria-label="Quick requests">
      {lesson
        ? LESSON_CHIPS.map((chip) => <button key={chip.label} className="chip" disabled={sending} onClick={() => void send(chip.text)}>{chip.label}</button>)
        : ASK_CHIPS.map((chip) => <button key={chip} className="chip" disabled={sending} onClick={() => void send(chip)}>{chip}</button>)}
    </div>

    {(listener.listening || speaking) && <div className="voice-status" role="status">
      {listener.listening ? <><span className="pulse-dot" /> {listener.transcript || 'Listening...'}</> : <><Volume2 size={14} /> Clario is speaking</>}
      {speaking && <button className="text-link" onClick={stopSpeaking}><Square size={11} /> Stop</button>}
    </div>}

    <form className="chat-composer" onSubmit={submit}>
      <textarea rows={2} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit() } }} placeholder={lesson ? 'Answer, ask, or say "continue"...' : 'Ask a question, or ask for a chart, plan or slides...'} aria-label="Message Clario" disabled={sending} />
      <div className="composer-foot">
        <label className="handsfree">
          {listenerSupported && lesson && <><input type="checkbox" checked={prefs.handsFree} onChange={(event) => setPrefs({ handsFree: event.target.checked })} /> <span>Hands-free</span></>}
        </label>
        <div className="composer-buttons">
          {listenerSupported && <button type="button" className={`mic-button ${listener.listening ? 'mic-live' : ''}`} aria-label={listener.listening ? 'Stop listening' : 'Speak'} aria-pressed={listener.listening} onClick={toggleMic} disabled={sending}><Mic size={17} /></button>}
          <button className="send-button" type="submit" aria-label="Send message" disabled={!draft.trim() || sending}>{sending ? <Loader2 size={15} className="spin" /> : <Send size={16} />}</button>
        </div>
      </div>
    </form>
    <p className="tutor-foot">{busy ? ' ' : 'Answers come from this document. Voice uses your browser, so nothing extra is uploaded.'}</p>
  </section>
}

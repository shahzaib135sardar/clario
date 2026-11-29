import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useAuth } from './auth/AuthProvider'
import { supabaseClient } from './lib/supabase'
import {
  deleteDocument,
  getDocument,
  listDocuments,
  getUsage,
  getResumeAnalysis,
  generateResumeAnalysis,
  type DocumentSummary,
  type ResumeAnalysisContent,
  type UsageCounts,
} from './lib/api'
import { uploadDocument, FileValidationError, type UploadStage } from './lib/uploadDocument'
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  ChevronRight,
  FileText,
  FileUp,
  FolderOpen,
  Loader2,
  Lock,
  LockKeyhole,
  Menu,
  Moon,
  Plus,
  Search,
  FileSearch,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { PageHero } from './components/PageHero'
import { EmptyState } from './components/EmptyState'
import { SkeletonList } from './components/Skeleton'
import { BottomTabs } from './components/BottomTabs'
import { InstallPrompt } from './components/InstallPrompt'
import { Turnstile } from './components/Turnstile'
import { JobsPage } from './pages/JobsPage'
import { PostJobPage } from './pages/PostJobPage'
import { TutorChat } from './components/TutorChat'
import { SettingsPages } from './pages/SettingsPages'
import { getNavItems, sectionTitle, type NavItem } from './lib/navigation'
import { getDisplayName, getInitials } from './lib/userDisplay'
import { useTheme } from './lib/theme'

type DocumentRecord = {
  id: string
  title: string
  type: 'PDF' | 'DOCX'
  updated: string
  size: string
  color: 'ink' | 'blue' | 'green' | 'red'
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB']
  let value = bytes / 1024
  let unitIndex = 0
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex += 1
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unitIndex]}`
}

function formatDocumentDate(iso: string): string {
  const date = new Date(iso)
  const now = new Date()
  const isSameDay = date.toDateString() === now.toDateString()
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const isYesterday = date.toDateString() === yesterday.toDateString()

  if (isSameDay) {
    return `Today, ${date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
  }
  if (isYesterday) return 'Yesterday'
  return date.toLocaleDateString(undefined, { month: 'short', day: '2-digit', year: 'numeric' })
}

function toDocumentRecord(summary: DocumentSummary): DocumentRecord {
  const isPdf = summary.fileType === 'application/pdf'
  return {
    id: summary.id,
    title: summary.fileName,
    type: isPdf ? 'PDF' : 'DOCX',
    updated: formatDocumentDate(summary.createdAt),
    size: formatFileSize(summary.fileSize),
    color: isPdf ? 'red' : 'green',
  }
}

function App() {
  const location = useLocation()
  const isAuthPage = location.pathname === '/login' || location.pathname === '/signup'
  const { user, isLoading } = useAuth()
  const theme = useTheme()
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [documents, setDocuments] = useState<DocumentSummary[]>([])
  const [documentsLoading, setDocumentsLoading] = useState(true)
  const [documentsError, setDocumentsError] = useState('')
  const [usage, setUsage] = useState<UsageCounts | null>(null)

  function showNotice(message: string) {
    setNotice(message)
    window.setTimeout(() => setNotice(''), 3200)
  }

  const refreshDocuments = useCallback(async () => {
    setDocumentsLoading(true)
    try {
      const { documents: fetched } = await listDocuments()
      setDocuments(fetched)
      setDocumentsError('')
    } catch (error) {
      setDocumentsError(error instanceof Error ? error.message : 'Could not load your documents.')
    } finally {
      setDocumentsLoading(false)
    }
  }, [])

  const refreshUsage = useCallback(async () => {
    try {
      setUsage(await getUsage())
    } catch {
      // Usage figures are a nice-to-have on the dashboard, not worth surfacing an error for.
    }
  }, [])

  useEffect(() => {
    if (user) {
      void refreshDocuments()
      void refreshUsage()
    }
  }, [user, refreshDocuments, refreshUsage])

  async function handleDeleteDocument(documentId: string) {
    try {
      await deleteDocument(documentId)
      setDocuments((current) => current.filter((doc) => doc.id !== documentId))
      showNotice('Document deleted.')
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Could not delete this document.')
    }
  }

  if (isAuthPage) {
    return <AuthPage mode={location.pathname === '/signup' ? 'signup' : 'login'} />
  }

  if (isLoading) {
    return <div className="auth-page"><p className="auth-loading">Checking your session...</p></div>
  }

  if (!user || !supabaseClient) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />
  }

  return (
    <div className="app-frame">
      <Sidebar mobileOpen={mobileNavOpen} closeMobile={() => setMobileNavOpen(false)} />
      <div className="app-main">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMobileNavOpen(true)}>
            <Menu size={19} />
          </button>
          <div className="breadcrumbs"><span>Clario</span><ChevronRight size={14} /><strong>{sectionTitle(location.pathname)}</strong></div>
          <div className="topbar-actions">
            <button className="icon-button theme-toggle" aria-label={theme.resolved === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} title={theme.resolved === 'dark' ? 'Light mode' : 'Dark mode'} onClick={() => theme.setChoice(theme.resolved === 'dark' ? 'light' : 'dark')}>{theme.resolved === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
            <Link className="avatar" to="/settings" aria-label="Settings and account" title={user.email ?? 'Settings'}>{getInitials(getDisplayName(user))}</Link>
          </div>
        </header>

        <main className="page-content">
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route
              path="/dashboard"
              element={
                <Dashboard
                  onUpload={() => setUploadOpen(true)}
                  documents={documents}
                  isLoading={documentsLoading}
                  loadError={documentsError}
                  onRetry={refreshDocuments}
                  onDelete={handleDeleteDocument}
                />
              }
            />
            <Route path="/documents/:id" element={<DocumentWorkspace />} />
            <Route path="/resume-analyzer" element={<ResumeAnalyzer showNotice={showNotice} />} />
            <Route path="/jobs" element={<JobsPage onUpload={() => setUploadOpen(true)} />} />
            <Route path="/post-job" element={<PostJobPage showNotice={showNotice} />} />
            <Route path="/ai-chat" element={<Navigate to="/dashboard" replace />} />
            <Route path="/settings/*" element={<SettingsPages showNotice={showNotice} usage={usage} />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </main>
      </div>

      <AnimatePresence>
        {uploadOpen && (
          <UploadDialog
            close={() => setUploadOpen(false)}
            onUploaded={(document) => {
              setDocuments((current) => [document, ...current.filter((doc) => doc.id !== document.id)])
              showNotice(`${document.fileName} is ready.`)
            }}
          />
        )}
      </AnimatePresence>
      <BottomTabs />
      <InstallPrompt />
      <AnimatePresence>
        {notice && <motion.div className="toast" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}>{notice}</motion.div>}
      </AnimatePresence>
    </div>
  )
}

function Sidebar({ mobileOpen, closeMobile }: { mobileOpen: boolean; closeMobile: () => void }) {
  return <>
    <button className={`sidebar-scrim ${mobileOpen ? 'visible' : ''}`} aria-label="Close navigation" onClick={closeMobile} />
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <Link to="/dashboard" className="brand" onClick={closeMobile}><span className="brand-mark">c</span><span>clario</span></Link>
      <nav className="side-nav side-nav-main" aria-label="Main navigation">
        {getNavItems().map((item) => <SidebarLink key={item.id} item={item} closeMobile={closeMobile} />)}
      </nav>
    </aside>
  </>
}

function SidebarLink({ item, closeMobile }: { item: NavItem; closeMobile: () => void }) {
  return <NavLink to={item.to} onClick={closeMobile} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
    {({ isActive }) => <>
      {isActive && <motion.span layoutId="nav-pill" className="nav-pill" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
      <item.icon size={17} /><span>{item.label}</span>
      {item.locked && <span className="nav-soon"><Lock size={10} /> Soon</span>}
    </>}
  </NavLink>
}

function Dashboard({
  onUpload,
  documents,
  isLoading,
  loadError,
  onRetry,
  onDelete,
}: {
  onUpload: () => void
  documents: DocumentSummary[]
  isLoading: boolean
  loadError: string
  onRetry: () => void
  onDelete: (documentId: string) => void
}) {
  const [query, setQuery] = useState('')
  const records = documents.map(toDocumentRecord)
  const filtered = records.filter((document) => document.title.toLowerCase().includes(query.toLowerCase()))

  return <motion.div className="dashboard-page" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
    <PageHero className="dashboard-heading" icon={FolderOpen} eyebrow="DOCUMENTS" title={<>Learn from your<br className="mobile-break" /> documents.</>} description="Add a PDF or Word file, then talk to it. Clario can teach it to you out loud.">
      <button className="button button-dark" onClick={onUpload}><Plus size={17} /> Add a document</button>
    </PageHero>

    <section className="documents-section">
      {records.length > 0 && <div className="document-toolbar"><label className="search-field"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a document" aria-label="Find a document" /></label></div>}
      <div className="document-list">
        <div className="document-list-head"><span>NAME</span><span>TYPE</span><span>ADDED</span><span>SIZE</span><span /></div>
        {isLoading && <><div className="empty-search" role="status"><Loader2 size={16} className="spin" /> Loading your documents...</div><SkeletonList count={3} /></>}
        {!isLoading && loadError && (
          <div className="empty-search">{loadError} <button className="text-link" onClick={onRetry}>Try again</button></div>
        )}
        {!isLoading && !loadError && filtered.map((document, index) => (
          <DocumentRow key={document.id} document={document} onDelete={onDelete} index={index} />
        ))}
        {!isLoading && !loadError && filtered.length === 0 && records.length > 0 && (
          <div className="empty-search">No documents match "{query}".</div>
        )}
        {!isLoading && !loadError && records.length === 0 && (
          <EmptyState icon={FileUp} title="No documents yet" action={<button className="button button-dark" onClick={onUpload}><Plus size={16} /> Add your first document</button>}>Add a PDF or DOCX, then ask it questions or have it taught to you by voice.</EmptyState>
        )}
      </div>
    </section>
  </motion.div>
}

function DocumentRow({ document, onDelete, index }: { document: DocumentRecord; onDelete: (documentId: string) => void; index: number }) {
  return <Link className="document-row" style={{ '--i': Math.min(index, 8) } as React.CSSProperties} to={`/documents/${document.id}`}>
    <span className="document-name"><span className={`file-icon file-${document.color}`}><FileText size={18} /></span><span className="document-copy"><strong>{document.title}</strong><small>{document.size}</small></span></span>
    <span className="file-type">{document.type}</span><span className="document-date">{document.updated}</span><span className="document-size">{document.size}</span>
    <button
      className="icon-button row-delete"
      aria-label={`Delete ${document.title}`}
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
        if (window.confirm(`Delete "${document.title}"? This cannot be undone.`)) onDelete(document.id)
      }}
    >
      <Trash2 size={15} />
    </button>
    <ChevronRight size={16} className="row-chevron" />
  </Link>
}

// --- Document workspace: one tutor conversation per document -------------

function DocumentWorkspace() {
  const { id = '' } = useParams()
  const [document, setDocument] = useState<DocumentRecord | null>(null)
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'not-found' | 'error'>('loading')

  useEffect(() => {
    let cancelled = false
    setLoadState('loading')
    getDocument(id)
      .then(({ document: summary }) => {
        if (cancelled) return
        setDocument(toDocumentRecord(summary))
        setLoadState('ready')
      })
      .catch((error: unknown) => {
        if (cancelled) return
        const status = error instanceof Error && 'status' in error ? (error as { status?: number }).status : undefined
        setLoadState(status === 404 ? 'not-found' : 'error')
      })
    return () => {
      cancelled = true
    }
  }, [id])

  if (loadState === 'loading') {
    return <div className="workspace-page"><div className="empty-search"><Loader2 size={16} className="spin" /> Loading document...</div></div>
  }
  if (loadState === 'not-found') {
    return <div className="workspace-page"><div className="empty-search">That document couldn't be found. <Link className="text-link" to="/dashboard">Back to documents</Link></div></div>
  }
  if (loadState === 'error' || !document) {
    return <div className="workspace-page"><div className="empty-search">Could not load this document. <Link className="text-link" to="/dashboard">Back to documents</Link></div></div>
  }

  return <motion.div className="workspace-page workspace-single" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
    <div className="workspace-topline"><Link to="/dashboard" className="back-link"><ArrowLeft size={15} /> Documents</Link></div>
    <div className="doc-title-row"><div><div className="eyebrow">{document.type} · ADDED {document.updated.toUpperCase()}</div><h1>{document.title}</h1></div></div>
    <TutorChat documentId={id} title={document.title} />
  </motion.div>
}

// --- Resume analyzer ------------------------------------------------------

function ResumeAnalyzer({ showNotice }: { showNotice: (message: string) => void }) {
  const [documents, setDocuments] = useState<DocumentSummary[]>([])
  const [documentsLoading, setDocumentsLoading] = useState(true)
  const [documentsError, setDocumentsError] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [jobDescription, setJobDescription] = useState('')
  const [analysis, setAnalysis] = useState<ResumeAnalysisContent | null>(null)
  const [loadingAnalysis, setLoadingAnalysis] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    listDocuments()
      .then(({ documents: fetched }) => {
        const ready = fetched.filter((doc) => doc.status === 'ready')
        setDocuments(ready)
        if (ready.length > 0) setSelectedId((current) => current || ready[0].id)
      })
      .catch((error: unknown) => setDocumentsError(error instanceof Error ? error.message : 'Could not load your documents.'))
      .finally(() => setDocumentsLoading(false))
  }, [])

  useEffect(() => {
    if (!selectedId) {
      setAnalysis(null)
      return
    }
    let cancelled = false
    setLoadingAnalysis(true)
    getResumeAnalysis(selectedId)
      .then(({ analysis: fetched }) => {
        if (cancelled) return
        setAnalysis(fetched?.content ?? null)
        if (fetched?.content.jobDescription) setJobDescription(fetched.content.jobDescription)
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoadingAnalysis(false)
      })
    return () => {
      cancelled = true
    }
  }, [selectedId])

  async function analyze() {
    if (!selectedId || !jobDescription.trim() || analyzing) return
    setAnalyzing(true)
    setError('')
    try {
      const { analysis: result } = await generateResumeAnalysis(selectedId, jobDescription.trim())
      setAnalysis(result.content)
      showNotice('Analysis complete.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not analyze this resume.')
    } finally {
      setAnalyzing(false)
    }
  }

  return <motion.div className="resume-page" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
    <PageHero eyebrow="CAREER TOOLS" title="Resume analyzer" icon={FileSearch} description="Compare one of your uploaded resumes against a job description and see exactly where it falls short." />

    <div className="resume-grid">
      <section className="resume-input-panel">
        <label className="resume-field">
          <span>Resume</span>
          {documentsLoading ? <div className="empty-search"><Loader2 size={16} className="spin" /> Loading your documents...</div>
            : documentsError ? <div className="empty-search">{documentsError}</div>
            : documents.length === 0 ? <div className="empty-search">Upload a PDF or Word resume from your dashboard first, then come back here.</div>
            : <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
                {documents.map((doc) => <option key={doc.id} value={doc.id}>{doc.fileName}</option>)}
              </select>}
        </label>
        <label className="resume-field">
          <span>Job description</span>
          <textarea rows={11} value={jobDescription} onChange={(event) => setJobDescription(event.target.value)} placeholder="Paste the job description you're targeting..." />
        </label>
        {error && <div className="upload-error" role="alert">{error}</div>}
        <button className="button button-dark button-wide" disabled={!selectedId || !jobDescription.trim() || analyzing} onClick={() => void analyze()}>
          {analyzing ? <Loader2 size={16} className="spin" /> : <Sparkles size={16} />} {analyzing ? 'Analyzing...' : 'Analyze fit'}
        </button>
        <p className="resume-disclaimer">Analysis is generated by an AI model and may be imperfect — use it as a starting point, not a final verdict.</p>
      </section>

      <section className="resume-results-panel">
        {loadingAnalysis && <><div className="empty-search" role="status"><Loader2 size={16} className="spin" /> Loading previous analysis...</div><SkeletonList count={2} /></>}
        {!loadingAnalysis && !analysis && <EmptyState icon={Sparkles} title="No analysis yet">Your analysis will appear here once you run it.</EmptyState>}
        {!loadingAnalysis && analysis && <ResumeAnalysisResult analysis={analysis} />}
      </section>
    </div>

    {selectedId && <Link className="jobs-link-card" to="/jobs"><span className="jobs-link-icon"><Briefcase size={18} /></span><span><strong>Find jobs for this resume</strong><small>See open roles that fit it, with links to the original listings.</small></span><ArrowRight size={16} /></Link>}
  </motion.div>
}

function ResumeAnalysisResult({ analysis }: { analysis: ResumeAnalysisContent }) {
  return <div className="resume-result">
    <div className="score-meter">
      <div className="score-ring" style={{ '--score': analysis.matchScore } as React.CSSProperties}><strong>{analysis.matchScore}</strong><span>/ 100</span></div>
      <div><strong>Match score</strong><p>{analysis.summary}</p></div>
    </div>
    <div className="resume-columns">
      <div><h4>Strengths</h4>{analysis.strengths.length === 0 ? <p className="resume-empty-note">None identified.</p> : <ul className="resume-list resume-list-good">{analysis.strengths.map((item, index) => <li key={index}>{item}</li>)}</ul>}</div>
      <div><h4>Gaps</h4>{analysis.gaps.length === 0 ? <p className="resume-empty-note">None identified.</p> : <ul className="resume-list resume-list-bad">{analysis.gaps.map((item, index) => <li key={index}>{item}</li>)}</ul>}</div>
    </div>
    {analysis.missingKeywords.length > 0 && <div className="resume-keywords"><h4>Missing keywords</h4><div className="keyword-chips">{analysis.missingKeywords.map((keyword, index) => <span key={index}>{keyword}</span>)}</div></div>}
    <div><h4>Suggestions</h4><ul className="resume-list">{analysis.suggestions.map((item, index) => <li key={index}>{item}</li>)}</ul></div>
  </div>
}

function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, isLoading, configurationError } = useAuth()
  const isSignup = mode === 'signup'
  const isRecovery = new URLSearchParams(location.search).get('recovery') === '1'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [feedback, setFeedback] = useState('')
  const [busy, setBusy] = useState(false)
  const turnstileSiteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '').trim()
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaReset, setCaptchaReset] = useState(0)
  const captchaRequired = turnstileSiteKey !== '' && !isRecovery

  if (user && !isRecovery) return <Navigate to="/dashboard" replace />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabaseClient) {
      setFeedback(configurationError ?? 'Supabase is not configured.')
      return
    }

    if (captchaRequired && !captchaToken) {
      setFeedback('Please complete the verification first.')
      return
    }

    setBusy(true)
    setFeedback('')

    if (isRecovery) {
      const { error } = await supabaseClient.auth.updateUser({ password })
      setBusy(false)
      if (error) setFeedback(error.message)
      else navigate('/dashboard', { replace: true })
      return
    }

    if (isSignup) {
      const { data, error } = await supabaseClient.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: fullName.trim() },
          emailRedirectTo: `${window.location.origin}/dashboard`,
          ...(captchaToken ? { captchaToken } : {}),
        },
      })
      setBusy(false)
      if (captchaRequired) setCaptchaReset((n) => n + 1) // tokens are single-use
      if (error) setFeedback(error.message)
      else if (data.session) navigate('/dashboard', { replace: true })
      else setFeedback('Check your email to confirm your account, then sign in.')
      return
    }

    const { error } = await supabaseClient.auth.signInWithPassword({
      email: email.trim(),
      password,
      ...(captchaToken ? { options: { captchaToken } } : {}),
    })
    setBusy(false)
    if (captchaRequired) setCaptchaReset((n) => n + 1) // tokens are single-use
    if (error) setFeedback(error.message)
    else navigate('/dashboard', { replace: true })
  }

  async function signInWithGoogle() {
    if (!supabaseClient) {
      setFeedback(configurationError ?? 'Supabase is not configured.')
      return
    }
    setBusy(true)
    const { error } = await supabaseClient.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/dashboard` },
    })
    setBusy(false)
    if (error) setFeedback(error.message)
  }

  async function sendPasswordReset() {
    if (!supabaseClient) {
      setFeedback(configurationError ?? 'Supabase is not configured.')
      return
    }
    if (!email.trim()) {
      setFeedback('Enter your email address first.')
      return
    }
    setBusy(true)
    const { error } = await supabaseClient.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/login?recovery=1`,
    })
    setBusy(false)
    setFeedback(error ? error.message : 'If an account exists for that address, a reset link is on its way.')
  }

  if (isRecovery && isLoading) {
    return <div className="auth-page"><p className="auth-loading">Checking your recovery link...</p></div>
  }

  return <div className="auth-page"><Link to="/dashboard" className="brand auth-brand"><span className="brand-mark">c</span><span>clario</span></Link><div className="auth-card"><div className="auth-overline">A CLEARER WAY TO WORK</div><h1>{isRecovery ? 'Choose a new password.' : isSignup ? 'Make room for clarity.' : 'Welcome back.'}</h1><p>{isRecovery ? 'Update your password to secure your account.' : isSignup ? 'Create your account to get started.' : 'Sign in to return to your workspace.'}</p>{!isRecovery && <><button className="google-button" disabled={busy} onClick={() => void signInWithGoogle()}><span className="google-mark">G</span>Continue with Google</button><div className="auth-divider"><span />or continue with email<span /></div></>}<form onSubmit={(event) => void submit(event)} className="auth-form">{isSignup && <label>Full name<input required autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="Your name" /></label>}{!isRecovery && <label>Email address<input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" /></label>}<label>{isRecovery ? 'New password' : 'Password'}<input required type="password" autoComplete={isRecovery || isSignup ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" minLength={8} /></label>{!isSignup && !isRecovery && <button type="button" className="forgot-button" disabled={busy} onClick={() => void sendPasswordReset()}>Forgot password?</button>}{captchaRequired && <Turnstile siteKey={turnstileSiteKey} onToken={setCaptchaToken} resetKey={captchaReset} />}{configurationError && <div className="auth-config-message" role="status">{configurationError} Add the values to <code>.env</code> and restart the dev server.</div>}{feedback && <div className="auth-feedback" role="status">{feedback}</div>}<button className="button button-dark button-wide" type="submit" disabled={busy || isLoading}>{busy ? 'Please wait...' : isRecovery ? 'Update password' : isSignup ? 'Create account' : 'Sign in'} {!busy && <ArrowRight size={16} />}</button></form>{!isRecovery && <p className="auth-switch">{isSignup ? 'Already have an account?' : 'New to Clario?'} <button onClick={() => navigate(isSignup ? '/login' : '/signup')}>{isSignup ? 'Sign in' : 'Create an account'}</button></p>}</div><div className="auth-foot"><LockKeyhole size={13} /> Private by design <span>·</span> Your files stay yours</div></div>
}

const UPLOAD_STAGE_COPY: Record<UploadStage, string> = {
  reading: 'Reading document in your browser...',
  uploading: 'Uploading to secure storage...',
  finishing: 'Verifying upload...',
  done: 'Done.',
}

function UploadDialog({ close, onUploaded }: { close: () => void; onUploaded: (document: DocumentSummary) => void }) {
  const [fileName, setFileName] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const [stage, setStage] = useState<UploadStage | null>(null)
  const busy = stage !== null && stage !== 'done'

  function acceptFile(file?: File) {
    if (!file) return
    const looksRight = /\.(pdf|docx)$/i.test(file.name) || file.type === 'application/pdf' || file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    if (!looksRight) { setError('Choose a PDF or DOCX file.'); setFileName(''); setSelectedFile(null); return }
    if (file.size > 25 * 1024 * 1024) { setError('This file is larger than 25 MB.'); setFileName(''); setSelectedFile(null); return }
    setError('')
    setFileName(file.name)
    setSelectedFile(file)
  }

  async function startUpload() {
    if (!selectedFile || busy) return
    setError('')
    try {
      const document = await uploadDocument(selectedFile, setStage)
      onUploaded(document)
      close()
    } catch (uploadError) {
      setStage(null)
      setError(uploadError instanceof FileValidationError || uploadError instanceof Error ? uploadError.message : 'Upload failed. Please try again.')
    }
  }

  return <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) close() }}><motion.div className="upload-modal" role="dialog" aria-modal="true" aria-labelledby="upload-title" initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98 }}><div className="modal-heading"><div><div className="eyebrow">ADD TO YOUR WORKSPACE</div><h2 id="upload-title">Bring a document in.</h2></div><button className="icon-button" aria-label="Close upload dialog" disabled={busy} onClick={close}><X size={18} /></button></div><label className={`upload-dropzone ${dragging ? 'drop-active' : ''}`} onDragOver={(event) => { event.preventDefault(); if (!busy) setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); if (!busy) acceptFile(event.dataTransfer.files[0]) }}><input type="file" disabled={busy} accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(event) => acceptFile(event.target.files?.[0])} /><span className="upload-symbol">{busy ? <Loader2 size={20} className="spin" /> : <FileUp size={20} />}</span><strong>{fileName || 'Drop your file here, or browse'}</strong><small>PDF or DOCX · Maximum file size 25 MB</small></label>{error && <div className="upload-error" role="alert">{error}</div>}<div className="upload-privacy"><ShieldCheck size={15} /><span>Files upload directly to private, encrypted storage — never through a third party.</span></div><div className="upload-preview-note">{stage && stage !== 'done' ? UPLOAD_STAGE_COPY[stage] : 'Text is extracted in your browser before anything uploads.'}</div><div className="modal-actions"><button className="button button-quiet" disabled={busy} onClick={close}>Cancel</button><button className="button button-dark" disabled={!fileName || busy} onClick={() => void startUpload()}>{busy ? 'Uploading...' : 'Upload'} {!busy && <Check size={15} />}</button></div></motion.div></motion.div>
}

export default App

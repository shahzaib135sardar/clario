import { lazy, Suspense, useState } from 'react'
import { BarChart3, Check, Download, FileChartColumnIncreasing, FileText, ListChecks, Loader2 } from 'lucide-react'
import type { ChatArtifact } from '../lib/api'

// What the tutor chat shows when someone asks for a summary, chart, plan or
// slides. These live inside the conversation, not on a screen of their own.

const DocumentBarChart = lazy(() => import('./DocumentBarChart'))

export function ChatArtifactCard({ artifact }: { artifact: ChatArtifact }) {
  switch (artifact.kind) {
    case 'summary':
      return <article className="chat-artifact">
        <span className="generated-label"><FileText size={14} /> SUMMARY</span>
        <h3>{artifact.content.headline}</h3>
        <p className="artifact-lede">{artifact.content.lede}</p>
        <ul className="summary-points">
          {artifact.content.points.map((point, index) => <li key={index}><span>{String(index + 1).padStart(2, '0')}</span><p><strong>{point.title}.</strong> {point.body}</p></li>)}
        </ul>
      </article>
    case 'chart': {
      const { title, lede, totalLabel, totalValue, sourceNote, series } = artifact.content
      return <article className="chat-artifact">
        <span className="generated-label"><BarChart3 size={14} /> {title.toUpperCase()}</span>
        <p className="artifact-lede chart-lede-top">{lede}</p>
        {totalValue && <div className="chart-total"><span>{totalLabel}</span><strong>{totalValue}</strong></div>}
        <Suspense fallback={<div className="empty-search"><Loader2 size={16} className="spin" /> Drawing the chart...</div>}>
          <DocumentBarChart series={series} />
        </Suspense>
        {sourceNote && <div className="artifact-meta"><span><FileText size={13} /> {sourceNote}</span></div>}
      </article>
    }
    case 'plan':
      return <PlanCard artifact={artifact} />
    case 'ppt': {
      const { deckTitle, deckSubtitle, slideCount } = artifact.content
      return <article className="chat-artifact">
        <span className="generated-label"><FileChartColumnIncreasing size={14} /> SLIDES</span>
        <h3>{deckTitle}</h3>
        <p className="artifact-lede">{deckSubtitle || `A ${slideCount}-slide deck made from this document.`}</p>
        <div className="ppt-details"><span>{slideCount} slides</span><span>Editable .pptx</span></div>
        {artifact.downloadUrl
          ? <a className="button button-dark" href={artifact.downloadUrl}><Download size={16} /> Download .pptx</a>
          : <p className="artifact-lede">The download link has expired. Ask for the slides again to get a new one.</p>}
      </article>
    }
  }
}

function PlanCard({ artifact }: { artifact: Extract<ChatArtifact, { kind: 'plan' }> }) {
  const [done, setDone] = useState<number[]>([])
  const { title, lede, tasks } = artifact.content
  const toggle = (index: number) => setDone((current) => (current.includes(index) ? current.filter((step) => step !== index) : [...current, index]))
  return <article className="chat-artifact">
    <span className="generated-label"><ListChecks size={14} /> ACTION PLAN</span>
    <h3>{title}</h3>
    <p className="artifact-lede">{lede}</p>
    <div className="plan-list">
      {tasks.map((task, index) => <label className={`plan-task ${done.includes(index) ? 'task-done' : ''}`} key={index}>
        <input type="checkbox" checked={done.includes(index)} onChange={() => toggle(index)} />
        <span className="custom-check">{done.includes(index) && <Check size={12} />}</span>
        <span className="task-text"><strong>{task.task}</strong><small>{[task.note, `${task.estimatedMinutes} min`].filter(Boolean).join(' · ')}</small></span>
      </label>)}
    </div>
    <div className="artifact-meta"><span>{done.length} of {tasks.length} done</span></div>
  </article>
}

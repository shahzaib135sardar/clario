import { Briefcase, FileSearch, FolderOpen, PlusSquare, Settings2, type LucideIcon } from 'lucide-react'

export type NavItem = {
  id: 'documents' | 'resume' | 'jobs' | 'post' | 'settings'
  to: string
  label: string
  shortLabel: string
  icon: LucideIcon
  /** True while a feature is switched off: shown with a lock and a "Soon" badge. */
  locked: boolean
  /** Whether the item gets a slot in the phone's bottom tab bar (Settings sits behind the avatar). */
  tab: boolean
}

export function getNavItems(): NavItem[] {
  return [
    { id: 'documents', to: '/dashboard', label: 'Documents', shortLabel: 'Docs', icon: FolderOpen, locked: false, tab: true },
    { id: 'resume', to: '/resume-analyzer', label: 'Resume', shortLabel: 'Resume', icon: FileSearch, locked: false, tab: true },
    { id: 'jobs', to: '/jobs', label: 'Jobs', shortLabel: 'Jobs', icon: Briefcase, locked: false, tab: true },
    { id: 'post', to: '/post-job', label: 'Post a job', shortLabel: 'Post', icon: PlusSquare, locked: false, tab: true },
    { id: 'settings', to: '/settings', label: 'Settings', shortLabel: 'Settings', icon: Settings2, locked: false, tab: false },
  ]
}

/** Title shown in the top bar's breadcrumb for the current path. */
export function sectionTitle(pathname: string): string {
  if (pathname.startsWith('/documents/')) return 'Document'
  if (pathname.startsWith('/settings')) return 'Settings'
  if (pathname.startsWith('/resume-analyzer')) return 'Resume'
  if (pathname.startsWith('/jobs')) return 'Jobs'
  if (pathname.startsWith('/post-job')) return 'Post a job'
  return 'Documents'
}

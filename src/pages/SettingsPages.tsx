import { useState } from 'react'
import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { BarChart3, LogOut, Palette, Settings2, ShieldCheck, User as UserIcon, Volume2 } from 'lucide-react'
import { PageHero } from '../components/PageHero'
import { useAuth } from '../auth/AuthProvider'
import { supabaseClient } from '../lib/supabase'
import { getDisplayName, getInitials } from '../lib/userDisplay'
import type { UsageCounts } from '../lib/api'
import { canListen, canSpeak, useVoicePrefs } from '../lib/voice'
import { useTheme, type ThemeChoice } from '../lib/theme'

type Props = { showNotice: (message: string) => void; usage: UsageCounts | null }

const SECTIONS = [
  { to: 'profile', label: 'Profile', icon: UserIcon },
  { to: 'appearance', label: 'Appearance', icon: Palette },
  { to: 'voice', label: 'Voice', icon: Volume2 },
  { to: 'usage', label: 'Usage', icon: BarChart3 },
  { to: 'security', label: 'Account', icon: ShieldCheck },
]

/** Settings shell: heading + sub-navigation, with each section as its own routed page. */
export function SettingsPages({ showNotice, usage }: Props) {
  return <div className="settings-page">
    <PageHero eyebrow="YOUR ACCOUNT" title="Settings" icon={Settings2} description="Your profile, appearance, voice and account." />
    <div className="settings-layout">
      <nav className="settings-nav" aria-label="Settings sections">
        {SECTIONS.map((section) => <NavLink key={section.to} to={`/settings/${section.to}`} className={({ isActive }) => (isActive ? 'settings-nav-active' : '')}><section.icon size={15} /><span>{section.label}</span></NavLink>)}
      </nav>
      <motion.div className="settings-content" key="settings-content" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
        <Routes>
          <Route index element={<Navigate to="profile" replace />} />
          <Route path="profile" element={<ProfileSection />} />
          <Route path="appearance" element={<AppearanceSection />} />
          <Route path="voice" element={<VoiceSection />} />
          <Route path="usage" element={<UsageSection usage={usage} />} />
          <Route path="security" element={<SecuritySection showNotice={showNotice} />} />
          <Route path="*" element={<Navigate to="profile" replace />} />
        </Routes>
      </motion.div>
    </div>
  </div>
}

function ProfileSection() {
  const { user } = useAuth()
  const displayName = getDisplayName(user)
  return <section id="profile" className="settings-section"><div className="settings-section-heading"><div><h2>Profile</h2><p>The account you are signed in with.</p></div></div><div className="profile-detail"><span className="avatar profile-large">{getInitials(displayName)}</span><span><strong>{displayName}</strong><small>{user?.email}</small></span></div></section>
}

const THEME_OPTIONS: { value: ThemeChoice; label: string; hint: string }[] = [
  { value: 'system', label: 'Automatic', hint: 'Follows your phone or computer' },
  { value: 'light', label: 'Light', hint: 'Always light' },
  { value: 'dark', label: 'Dark', hint: 'Always dark' },
]

function AppearanceSection() {
  const { choice, setChoice } = useTheme()
  return <section id="appearance" className="settings-section"><div className="settings-section-heading"><div><h2>Appearance</h2><p>Choose light or dark. This is saved on this device.</p></div></div>
    <div className="theme-options" role="radiogroup" aria-label="Theme">
      {THEME_OPTIONS.map((option) => <button key={option.value} role="radio" aria-checked={choice === option.value} className={`theme-option ${choice === option.value ? 'selected' : ''}`} onClick={() => setChoice(option.value)}><strong>{option.label}</strong><small>{option.hint}</small></button>)}
    </div>
  </section>
}

function VoiceSection() {
  const [prefs, setPrefs] = useVoicePrefs()
  const speaks = canSpeak()
  const listens = canListen()
  return <section id="voice" className="settings-section"><div className="settings-section-heading"><div><h2>Voice</h2><p>How the tutor talks and listens. It uses your browser&apos;s own voices, so quality depends on your device.</p></div></div>
    <label className="setting-row"><span><strong>Read replies aloud</strong><small>During lessons and when you speak a question.</small></span><input type="checkbox" checked={prefs.readAloud} disabled={!speaks} onChange={(event) => setPrefs({ readAloud: event.target.checked })} /></label>
    <label className="setting-row"><span><strong>Hands-free lessons</strong><small>Clario starts listening after each spoken segment.</small></span><input type="checkbox" checked={prefs.handsFree} disabled={!listens} onChange={(event) => setPrefs({ handsFree: event.target.checked })} /></label>
    <label className="setting-row"><span><strong>Speaking speed</strong><small>{prefs.rate.toFixed(1)}x</small></span><input type="range" min={0.7} max={1.5} step={0.1} value={prefs.rate} disabled={!speaks} onChange={(event) => setPrefs({ rate: Number(event.target.value) })} /></label>
    {!speaks && <p className="resume-disclaimer">This browser can&apos;t read text aloud.</p>}
    {!listens && <p className="resume-disclaimer">This browser can&apos;t listen to your voice. Chrome on Android and Safari on iPhone work best; typing always works.</p>}
  </section>
}

function UsageSection({ usage }: { usage: UsageCounts | null }) {
  return <section id="usage" className="settings-section"><div className="settings-section-heading"><div><h2>Usage</h2><p>What you have done in Clario so far.</p></div></div><div className="usage-stats"><div><strong>{usage ? usage.documents : '—'}</strong><span>Documents</span></div><div><strong>{usage ? usage.conversations : '—'}</strong><span>AI conversations</span></div><div><strong>{usage ? usage.artifacts : '—'}</strong><span>Generated items</span></div></div></section>
}

function SecuritySection({ showNotice }: { showNotice: Props['showNotice'] }) {
  const navigate = useNavigate()
  const [signingOut, setSigningOut] = useState(false)

  async function signOut() {
    if (!supabaseClient) return
    setSigningOut(true)
    const { error } = await supabaseClient.auth.signOut()
    setSigningOut(false)
    if (error) {
      showNotice(error.message)
      return
    }
    navigate('/login', { replace: true })
  }

  return <section id="security" className="settings-section"><div className="settings-section-heading"><div><h2>Account</h2><p>Sign out of Clario on this device.</p></div></div><div className="setting-row"><span><strong>Sign-in method</strong><small>Email and password</small></span><span className="security-status"><ShieldCheck size={14} /> Protected</span></div><button className="signout-button" disabled={signingOut} onClick={() => void signOut()}><LogOut size={16} /> {signingOut ? 'Signing out...' : 'Sign out'}</button></section>
}

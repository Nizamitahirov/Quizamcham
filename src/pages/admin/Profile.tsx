import { useEffect, useState } from 'react'
import { Link, useOutletContext, useSearchParams } from 'react-router-dom'
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth'
import { Award, Building2, Dices, Image as ImageIcon, Sparkles, KeyRound, Save, SlidersHorizontal, UserRound } from 'lucide-react'
import { loadProfile, saveProfile } from '../../firebase/db'
import { updateMyProfile } from '../../lib/account'
import { PhotoUpload } from '../../components/PhotoUpload'
import { BrandSettings } from '../../components/BrandSettings'
import { CertSettings } from '../../components/CertSettings'
import { withDefaults } from '../../lib/defaults'
import { t } from '../../i18n/az'
import { PageHeader, Spinner } from '../../components/ui'
import { Field, Section, Tabs } from '../../components/kit'
import { Avatar } from '../../components/Avatar'
import { PRESETS, randomAvatar } from '../../components/AvatarPicker'
import { useAvatarThumb } from '../../lib/avatar3d'
import type { AvatarData } from '../../types'

/** Profil üçün 3D avatar seçimi (varsa) və ya studiyaya keçid. */
function My3D({ uid, selected, onPick }: { uid?: string; selected: boolean; onPick: (a: AvatarData) => void }) {
  const thumb = useAvatarThumb(uid)
  if (!uid) return null
  if (!thumb) return <Link to="/avatar" className="btn btn-soft btn-sm"><Sparkles />{t.av.create}</Link>
  return (
    <button type="button" onClick={() => onPick({ style: '3d', seed: uid })} title={t.av.mine} aria-label={t.av.mine}
      className={`relative rounded-full p-0.5 transition ${selected ? 'ring-2 ring-brand ring-offset-2 ring-offset-[#10122A]' : 'opacity-90 hover:opacity-100'}`}>
      <Avatar avatar={{ style: '3d', seed: uid }} size={52} />
      <span className="chip chip-brand absolute -bottom-1 -right-2 px-1.5 py-0 text-[9px]">3D</span>
    </button>
  )
}
import { SettingsForm } from '../../components/QuizSettingsForm'
import type { AdminState } from '../../firebase/auth'
import type { QuizSettings, TrainerProfile } from '../../types'

type Tab = 'personal' | 'look' | 'brand' | 'cert' | 'defaults' | 'security'
const TAB_IDS: Tab[] = ['personal', 'look', 'brand', 'cert', 'defaults', 'security']

export default function Profile() {
  const admin = useOutletContext<AdminState>()
  const { user } = admin
  const uid3d = user?.uid
  const [p, setP] = useState<TrainerProfile | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [cur, setCur] = useState('')
  const [pw, setPw] = useState('')
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null)
  // aktiv bölmə URL-də (?tab=…) — yeniləmədə və paylaşılan keçiddə qalır
  const [sp, setSp] = useSearchParams()
  const tab: Tab = TAB_IDS.includes(sp.get('tab') as Tab) ? (sp.get('tab') as Tab) : 'personal'
  const setTab = (v: Tab) => setSp((s) => { s.set('tab', v); return s }, { replace: true })

  useEffect(() => {
    if (!user) return
    void loadProfile(user.uid).then((x) => setP(x ?? { name: '', title: '', org: '', bio: '', email: user.email ?? '', avatar: randomAvatar(), defaults: {} }))
  }, [user])
  if (!p || !user) return <div className="p-10"><Spinner /></div>

  const set = (patch: Partial<TrainerProfile>) => { setP({ ...p, ...patch }); setMsg('') }
  const defaults = withDefaults(p.defaults as QuizSettings)
  const save = async () => {
    setBusy(true)
    try { await saveProfile(user.uid, { ...p, email: user.email ?? '' }); setMsg(t.profile.saved) } catch { setMsg(t.app.error) } finally { setBusy(false) }
  }
  const changePw = async () => {
    setPwMsg(null)
    if (pw.length < 8) return setPwMsg({ ok: false, text: t.profile.pwShort })
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email ?? '', cur))
      await updatePassword(user, pw)
      setCur(''); setPw('')
      setPwMsg({ ok: true, text: t.profile.pwChanged })
    } catch (e) {
      const code = (e as { code?: string }).code ?? ''
      setPwMsg({ ok: false, text: code.includes('wrong-password') || code.includes('invalid-credential') ? t.profile.pwWrong : t.app.error })
    }
  }

  const T = t.profile.tabs
  const TABS: { value: Tab; label: string; icon: typeof UserRound }[] = [
    { value: 'personal', label: T.personal, icon: UserRound },
    { value: 'look', label: T.look, icon: ImageIcon },
    { value: 'brand', label: T.brand, icon: Building2 },
    { value: 'cert', label: T.cert, icon: Award },
    { value: 'defaults', label: T.defaults, icon: SlidersHorizontal },
    { value: 'security', label: T.security, icon: KeyRound },
  ]
  // yadda saxla düyməsi yalnız lokal dəyişən bölmələrdə (brend/sertifikat öz-özünə saxlanır, şifrə ayrıca)
  const needsSave = tab === 'personal' || tab === 'look' || tab === 'defaults'

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-8">
      <PageHeader title={t.profile.title} sub={t.profile.sub}>
        {msg && <span className="text-sm font-semibold text-ok" role="status">{msg}</span>}
        {needsSave && <button className="btn btn-primary" disabled={busy} onClick={() => void save()}><Save />{t.app.save}</button>}
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
          {/* Önizləmə — lobbidə belə görünür */}
          <div className="noise clip-round relative isolate overflow-hidden rounded-3xl bg-night p-5 text-[#fff]">
            <div className="pointer-events-none absolute -bottom-24 -left-16 h-48 w-48 rounded-full opacity-50 blur-3xl" style={{ background: '#E8202A' }} />
            <div className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full opacity-60 blur-3xl" style={{ background: '#FF7A1A' }} />
            <div className="relative mb-4 text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">{t.profile.previewHint}</div>
            <div className="relative flex items-center gap-4 lg:flex-col lg:text-center">
              <div className="shrink-0 rounded-full p-1" style={{ background: 'var(--grad)' }}>
                {p.photoUrl ? <img src={p.photoUrl} alt="" className="h-16 w-16 rounded-full object-cover lg:h-24 lg:w-24" /> : p.avatar ? <><span className="lg:hidden"><Avatar avatar={p.avatar} size={64} /></span><span className="hidden lg:block"><Avatar avatar={p.avatar} size={96} /></span></> : <span className="flex h-16 w-16 items-center justify-center rounded-full bg-night font-display text-xl font-black lg:h-24 lg:w-24 lg:text-3xl">{(p.name || user.email || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()}</span>}
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-widest text-white/50">{t.profile.trainer}</div>
                <div className="truncate text-xl font-black">{p.name || '—'}</div>
                {(p.title || p.org) && <div className="truncate text-sm text-white/70">{[p.title, p.org].filter(Boolean).join(' · ')}</div>}
              </div>
            </div>
          </div>
          {/* masaüstü: şaquli bölmə menyusu */}
          <nav className="card hidden flex-col gap-1 p-2 lg:flex" role="tablist" aria-orientation="vertical" aria-label={t.profile.title}>
            {TABS.map((x) => (
              <button key={x.value} type="button" role="tab" aria-selected={tab === x.value} onClick={() => setTab(x.value)}
                className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold transition-colors ${tab === x.value ? 'glossy bg-[var(--primary)] text-[#fff] shadow-[var(--shadow-brand)]' : 'text-fg2 hover:bg-white/[.05] hover:text-fg'}`}>
                <x.icon className="h-[18px] w-[18px] shrink-0" />{x.label}
              </button>
            ))}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-col gap-4">
          {/* mobil/planşet: üfüqi tablar */}
          <div className="lg:hidden"><Tabs id="profile" value={tab} onChange={setTab} tabs={TABS} /></div>

          <div key={tab} className="animate-fade-in flex flex-col gap-4">
            {tab === 'personal' && (
              <Section icon={UserRound} title={T.personal} sub={t.profile.sub}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t.profile.name}><input className="input" value={p.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} /></Field>
                  <Field label={t.profile.jobTitle}><input className="input" value={p.title ?? ''} maxLength={60} onChange={(e) => set({ title: e.target.value })} /></Field>
                  <Field label={t.profile.org} className="sm:col-span-2"><input className="input" value={p.org ?? ''} maxLength={60} onChange={(e) => set({ org: e.target.value })} /></Field>
                  <Field label={t.profile.bio} className="sm:col-span-2"><textarea className="input" rows={4} maxLength={280} value={p.bio ?? ''} onChange={(e) => set({ bio: e.target.value })} /></Field>
                </div>
              </Section>
            )}

            {tab === 'look' && (
              <Section icon={ImageIcon} title={T.look} sub={t.profile.previewHint}>
                <div className="flex flex-col gap-6">
                  <Field label={t.profile.photo}>
                    <PhotoUpload value={p.photoUrl} size={64} onChange={async (url) => {
                      set({ photoUrl: url }); await saveProfile(user.uid, { photoUrl: url })
                      // hesab menyusu və "Hesabım" da eyni şəkli göstərsin (qeydiyyat profili varsa)
                      await updateMyProfile(user.uid, { photoURL: url || user.photoURL || '' }).catch(() => {})
                    }}>
                      {p.photoUrl ? <img src={p.photoUrl} alt="" className="h-16 w-16 rounded-full object-cover" /> : p.avatar ? <Avatar avatar={p.avatar} size={64} /> : <span className="block h-16 w-16 rounded-full bg-white/10" />}
                    </PhotoUpload>
                  </Field>
                  <Field label={t.profile.avatar}>
                    <div className="flex flex-wrap items-center gap-2">
                      <My3D uid={uid3d} selected={p.avatar?.style === '3d'} onPick={(a) => set({ avatar: a, photoUrl: '' })} />
                      {PRESETS.map((a, i) => {
                        const on = p.avatar?.seed === a.seed && p.avatar?.style === a.style
                        return <button key={a.style + a.seed} type="button" aria-label={`${t.profile.avatar} ${i + 1}`} aria-pressed={on} onClick={() => set({ avatar: a, photoUrl: '' })} className={`rounded-full p-0.5 transition ${on ? 'ring-2 ring-brand ring-offset-2' : 'opacity-80 hover:opacity-100'}`}><Avatar avatar={a} size={44} /></button>
                      })}
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => set({ avatar: randomAvatar(), photoUrl: '' })}><Dices />{t.join.random}</button>
                    </div>
                  </Field>
                </div>
              </Section>
            )}

            {tab === 'brand' && <BrandSettings admin={admin} profile={p} onChange={(brand) => setP((x) => (x ? { ...x, brand } : x))} />}
            {tab === 'cert' && <CertSettings admin={admin} profile={p} onChange={(cert) => setP((x) => (x ? { ...x, cert } : x))} />}

            {tab === 'defaults' && (
              <>
                <div className="flex items-center gap-3">
                  <span className="icon-tile"><SlidersHorizontal className="h-5 w-5" /></span>
                  <div><h2 className="text-lg font-bold">{t.profile.defaults}</h2><p className="text-xs text-muted">{t.profile.defaultsSub}</p></div>
                </div>
                <SettingsForm s={defaults} onChange={(patch) => set({ defaults: { ...defaults, ...patch } })} />
              </>
            )}

            {tab === 'security' && (
              <Section icon={KeyRound} title={t.profile.security} sub={user.email ?? ''}>
                <div className="grid items-end gap-4 md:grid-cols-[1fr_1fr_auto]">
                  <Field label={t.profile.currentPw}><input className="input" type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} /></Field>
                  <Field label={t.profile.newPw}><input className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
                  <button className="btn btn-secondary" disabled={!cur || !pw} onClick={() => void changePw()}>{t.profile.changePw}</button>
                </div>
                {pwMsg && <p className={`mt-3 text-sm font-semibold ${pwMsg.ok ? 'text-ok' : 'text-red-300'}`}>{pwMsg.text}</p>}
              </Section>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

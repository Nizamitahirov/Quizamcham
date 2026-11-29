import { confirmDialog } from '../../components/dialogs'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fmtTime } from '../../lib/format'
import { Link, useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { DndContext, PointerSensor, KeyboardSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { duplicateQuiz, copyQuestionTo, listQuizzes, loadAppSettings, loadQuiz, quizToJson, saveQuizFull, setQuizShared, setQuizEditors } from '../../firebase/db'
import { logAudit } from '../../lib/audit'
import { catalogMeta, ModerationError, publishToCatalog, unpublish } from '../../lib/account'
import type { ModIssue } from '../../../server/src/moderation'
import { compressImage } from '../../lib/image'
import { canManage, isQuizOwner, orgScope, scopeUid } from '../../lib/access'
import { launchQuiz, toPublic } from '../../lib/gameEngine'
import { validateQuestion } from '../../lib/validate'
import { download } from '../../lib/csv'
import { ALL_TYPES, PREMIUM_TYPES, TIME_OPTIONS, convertType, newQuestion, uid6 } from '../../lib/defaults'
import { useAdmin } from '../../firebase/auth'
import { hasFeature } from '../../lib/roles'
import { parseBlanks } from '../../lib/scoring'
import { LockedCard, PremiumBadge, useFeature } from '../../components/Premium'

/** Plan bu sual növünə icazə verirmi? (yeni növlər — Təlimçi/Pro planlarında) */
function useTypeAllowed() {
  const admin = useAdmin()
  return (x: QuestionType) => { const f = PREMIUM_TYPES[x]; return !f || hasFeature(admin.plan.tier, f) }
}
/** Növ seçimi: icazəsiz növlər 👑 ilə göstərilir və seçilə bilmir. */
function TypeOptions() {
  const allowed = useTypeAllowed()
  return <>{ALL_TYPES.map((x) => <option key={x} value={x} disabled={!allowed(x)}>{TYPE_ICON[x]} {t.types[x]}{allowed(x) ? '' : ` 👑 ${t.acct.plans[PREMIUM_TYPES[x] === 'premiumTypes' ? 'pro' : 'trainer'].title}`}</option>)}</>
}
import { DropMenu, Tabs } from '../../components/kit'
import { SettingsForm } from '../../components/QuizSettingsForm'
import { Check, ListChecks, Library, BookOpenCheck, Sparkles, Users } from 'lucide-react'
import { MoreHorizontal, Lock, FolderInput, ImageUp, Tag, X, ArrowLeft, Copy, Download, Eye, GripVertical, Play, Plus, Settings2, Trash2, Undo2, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react'
import { az, catLabel, t } from '../../i18n/az'
import { Modal, Spinner, Toggle } from '../../components/ui'
import { TILE_COLORS, Shape } from '../../components/AnswerTile'
import { QuestionInput } from '../player/QuestionInputs'
import type { AdminState } from '../../firebase/auth'
import type { Question, QuestionType, Quiz, QuizSettings } from '../../types'

type Snapshot = { quiz: Quiz; questions: Question[] }
type SaveState = 'saved' | 'dirty' | 'saving' | 'error'

const TYPE_ICON: Record<QuestionType, string> = { single: '◉', multi: '☑', truefalse: '⚖', type: '⌨', poll: '📊', order: '⇅', slider: '🎚', wordcloud: '☁', open: '💬', slide: '🖼', match: '⇄', fill: '▁', hotspot: '◎' }

export default function QuizEditor() {
  const { quizId } = useParams()
  const admin = useOutletContext<AdminState>()
  const { user } = admin
  const nav = useNavigate()
  // AI ilə yaradılmış quiz — istifadədən əvvəl yoxlama xatırlatması
  const [aiBanner, setAiBanner] = useState(!!(useLocation().state as { ai?: boolean } | null)?.ai)
  const [quiz, setQuiz] = useState<Quiz | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [sel, setSel] = useState<string | null>(null)
  const [state, setState] = useState<SaveState>('saved')
  const [savedAt, setSavedAt] = useState<Date | null>(null)
  const [tab, setTab] = useState<'questions' | 'settings'>('questions')
  const [copying, setCopying] = useState<Question | null>(null)
  const [showPreview, setShowPreview] = useState(false)
  const [launching, setLaunching] = useState(false)
  const [defaultTime, setDefaultTime] = useState<number | null>(null)
  const [undoCount, setUndoCount] = useState(0)
  const dirty = useRef<Set<string>>(new Set())
  const removed = useRef<string[]>([])
  const undoStack = useRef<Snapshot[]>([])
  const latest = useRef<Snapshot | null>(null)
  const timer = useRef<number | null>(null)

  useEffect(() => {
    if (!quizId) return
    void loadQuiz(quizId).then((d) => {
      if (!d) return nav('/admin/quizzes')
      setQuiz(d.quiz)
      setQuestions(d.questions)
      setSel(d.questions[0]?.id ?? null)
      latest.current = d
    })
    void loadAppSettings().then((s) => setDefaultTime(s.defaultTime))
  }, [quizId, nav])

  const save = useCallback(async () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null }
    const snap = latest.current
    if (!snap) return
    const d = new Set(dirty.current)
    const r = [...removed.current]
    dirty.current.clear()
    removed.current = []
    setState('saving')
    try {
      await saveQuizFull(snap.quiz, snap.questions, d, r)
      setSavedAt(new Date())
      setState(dirty.current.size || removed.current.length ? 'dirty' : 'saved')
    } catch {
      d.forEach((x) => dirty.current.add(x))
      removed.current.push(...r)
      setState('error')
    }
  }, [])

  // Səhifədən çıxanda yadda saxlanılmamış dəyişiklikləri yaz
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (timer.current) { void save(); e.preventDefault() } }
    window.addEventListener('beforeunload', h)
    return () => { window.removeEventListener('beforeunload', h); if (timer.current) void save() }
  }, [save])

  const readOnly = !!quiz && !canManage(admin, quiz.ownerUid, quiz.orgId, quiz.editors)
  const owner = !!quiz && isQuizOwner(admin, quiz.ownerUid, quiz.orgId)
  const readOnlyRef = useRef(false)
  useEffect(() => { readOnlyRef.current = readOnly }, [readOnly])
  const commit = useCallback((nextQuiz: Quiz, nextQs: Question[], dirtyIds: string[] = [], opts: { noUndo?: boolean } = {}) => {
    if (latest.current && !opts.noUndo) {
      undoStack.current.push(latest.current)
      if (undoStack.current.length > 20) undoStack.current.shift()
    }
    setUndoCount(undoStack.current.length)
    latest.current = { quiz: nextQuiz, questions: nextQs }
    setQuiz(nextQuiz)
    setQuestions(nextQs)
    dirtyIds.forEach((id) => dirty.current.add(id))
    if (readOnlyRef.current) return // başqasının quizi: yerli baxış, yadda saxlanılmır
    setState('dirty')
    if (timer.current) clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void save(), 1500)
  }, [save])

  const undo = () => {
    const prev = undoStack.current.pop()
    setUndoCount(undoStack.current.length)
    if (!prev || !latest.current) return
    const curIds = new Set(latest.current.questions.map((q) => q.id))
    prev.questions.forEach((q) => dirty.current.add(q.id))
    curIds.forEach((id) => { if (!prev.questions.some((q) => q.id === id)) removed.current.push(id) })
    removed.current = removed.current.filter((id) => !prev.questions.some((q) => q.id === id))
    commit(prev.quiz, prev.questions, [], { noUndo: true })
    if (!prev.questions.some((q) => q.id === sel)) setSel(prev.questions[0]?.id ?? null)
  }

  const errors = useMemo(() => new Map(questions.map((q) => [q.id, validateQuestion(q)])), [questions])
  const errCount = [...errors.values()].filter((e) => e.length).length

  if (!quiz) return <div className="p-10 text-ink"><Spinner /></div>

  const setQuizField = (patch: Partial<Quiz>) => commit({ ...quiz, ...patch }, questions)
  const setSettings = (patch: Partial<QuizSettings>) => commit({ ...quiz, settings: { ...quiz.settings, ...patch } }, questions)
  const updateQ = (q: Question) => commit(quiz, questions.map((x) => (x.id === q.id ? q : x)), [q.id])
  const addQ = (type: QuestionType = 'single') => {
    const q = newQuestion(type)
    if (type === 'single' || type === 'multi') q.timeLimit = defaultTime ?? quiz.settings.defaultTime
    const i = questions.findIndex((x) => x.id === sel)
    const next = [...questions]
    next.splice(i >= 0 ? i + 1 : next.length, 0, q)
    commit(quiz, next, [q.id])
    setSel(q.id)
  }
  const dupQ = (q: Question) => {
    const c = { ...JSON.parse(JSON.stringify(q)), id: uid6() } as Question
    const i = questions.findIndex((x) => x.id === q.id)
    const next = [...questions]
    next.splice(i + 1, 0, c)
    commit(quiz, next, [c.id])
    setSel(c.id)
  }
  const delQ = async (q: Question) => {
    if (!(await confirmDialog({ title: t.editor.deleteQ, danger: true }))) return
    removed.current.push(q.id)
    dirty.current.delete(q.id)
    const i = questions.findIndex((x) => x.id === q.id)
    const next = questions.filter((x) => x.id !== q.id)
    commit(quiz, next)
    setSel(next[Math.min(i, next.length - 1)]?.id ?? null)
  }
  const reorder = (from: number, to: number) => commit(quiz, arrayMove(questions, from, to))

  const unchecked = questions.filter((q) => q.aiReview).length
  const markChecked = (ids: string[]) => commit(quiz, questions.map((x) => { if (!ids.includes(x.id) || !x.aiReview) return x; const c = { ...x }; delete c.aiReview; return c }), ids)
  const launch = async () => {
    if (errCount || !questions.length) return
    // AI sualları yoxlanmayıbsa — zalın qarşısında səhv cavabla qarşılaşmamaq üçün xəbərdarlıq
    if (unchecked && !(await confirmDialog({ title: t.ux.aiUnchecked(unchecked), body: t.ux.aiLaunchWarn, ok: t.ux.launchAnyway }))) return
    setLaunching(true)
    try {
      await save()
      nav(await launchQuiz(quiz.id, user!.uid))
    } finally {
      setLaunching(false)
    }
  }

  const current = questions.find((q) => q.id === sel) ?? null
  const status = state === 'saving' ? t.editor.saving : state === 'error' ? t.editor.saveError : state === 'dirty' ? t.editor.unsaved
    : savedAt ? t.editor.saved(fmtTime(savedAt)) : ''

  return (
    <div className="mx-auto max-w-[1600px] p-3 sm:p-6">
      {/* Yuxarı panel: 1-ci sıra — başlıq, saxlanma vəziyyəti, əsas əməliyyatlar; 2-ci sıra — paylaşma və dərc */}
      <div className="card mb-4 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/admin/quizzes" className="btn btn-ghost-dark btn-icon" aria-label={t.app.back} title={t.app.back}><ArrowLeft /></Link>
          <input className="input w-14 px-1 text-center text-2xl" aria-label={t.editor.coverEmoji} title={t.editor.coverEmoji} value={quiz.coverEmoji} maxLength={4} onChange={(e) => setQuizField({ coverEmoji: e.target.value })} />
          <input type="color" aria-label={t.editor.coverColor} title={t.editor.coverColor} className="h-[46px] w-12 cursor-pointer rounded-xl border border-line bg-panel p-1" value={quiz.coverColor} onChange={(e) => setQuizField({ coverColor: e.target.value })} />
          <input className="input min-w-48 flex-1 text-base font-bold" aria-label={t.editor.title} placeholder={t.editor.title} value={quiz.title} maxLength={80} onChange={(e) => setQuizField({ title: e.target.value })} />
          {/* saxlanma vəziyyəti həmişə görünür: avtomatik saxlanılır / saxlanılır… / saxlanıldı / xəta (+ indi saxla) */}
          {!readOnly && (
            <span className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${state === 'error' ? 'border-red-500/30 text-red-300' : state === 'saved' ? 'border-green-500/25 text-ok' : 'border-line text-muted'}`} role="status">
              {state === 'saving' ? <Loader2 className="h-4 w-4 animate-spin" /> : state === 'error' ? <AlertTriangle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
              {status || t.ux.autosave}
              {(state === 'error' || state === 'dirty') && <button type="button" className="ml-1 font-bold underline" onClick={() => void save()}>{t.ux.saveNow}</button>}
            </span>
          )}
          <button className="btn btn-ghost-dark" disabled={!undoCount} onClick={undo} title={t.ux.undo}><Undo2 /><span className="hidden xl:inline">{t.ux.undo}</span></button>
          <button className="btn btn-secondary" disabled={!current} onClick={() => setShowPreview(true)}><Eye />{t.ux.preview}</button>
          <button className="btn btn-primary" disabled={launching || errCount > 0 || !questions.length || !admin.perms.runGames} title={errCount ? t.admin.cannotLaunch : undefined} onClick={() => void launch()}>
            <Play className="fill-current" />{launching ? t.admin.launching : t.admin.launch}
          </button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-muted">{t.ux.shareBar}</span>
          {owner && quiz.ownerUid === admin.user?.uid && <CoEditors quizId={quiz.id} initial={quiz.editors ?? []} onChange={(editors) => setQuiz((x) => (x ? { ...x, editors } : x))} />}
          {(admin.perms.publish || (admin.perms.createQuiz && quiz.ownerUid === admin.user?.uid)) && (
            <PublishButton quizId={quiz.id} trusted={!!admin.perms.console} author={admin.user?.displayName || admin.user?.email?.split('@')[0] || ''} />
          )}
          {!readOnly && admin.perms.share && (
            <button className={`btn btn-sm ${quiz.shared ? 'btn-secondary text-green-300' : 'btn-ghost-dark'}`} title={t.admin.shareHint} aria-pressed={!!quiz.shared}
              onClick={async () => {
                const next = !quiz.shared
                try { await setQuizShared(quiz.id, next); setQuiz((q) => (q ? { ...q, shared: next } : q)); void logAudit(next ? 'quiz_shared' : 'quiz_unshared', { target: quiz.id, details: { title: quiz.title } }) } catch { /* icazə yoxdur */ }
              }}><Library />{quiz.shared ? t.admin.shared : t.admin.share}</button>
          )}
          <div className="ml-auto">
            <DropMenu label={t.ux.more} items={[
              { label: t.editor.exportJson, icon: Download, onClick: () => download(`${quiz.title || 'quiz'}.json`, JSON.stringify(quizToJson(quiz, questions), null, 2), 'application/json') },
            ]}><MoreHorizontal /></DropMenu>
          </div>
        </div>
      </div>
      {readOnly && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-300">
          <Lock className="h-4 w-4" /><span className="flex-1">{t.admin.readOnly}</span>
          <button className="btn btn-secondary btn-sm" onClick={async () => { const id = await duplicateQuiz(quiz.id, user!.uid, t.admin.copySuffix); if (id) nav(`/admin/quiz/${id}`) }}><Copy />{t.admin.makeCopy}</button>
        </div>
      )}
      <div className="mb-4 grid gap-3 md:grid-cols-[2fr_1fr]">
        <textarea className="input min-h-12" placeholder={t.editor.description} value={quiz.description} maxLength={300} rows={1} onChange={(e) => setQuizField({ description: e.target.value })} />
        <div className="relative">
          <Tag className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input className="input pl-9" aria-label={t.tags.label} placeholder={t.tags.placeholder} defaultValue={(quiz.tags ?? []).join(', ')}
            onBlur={(e) => setQuizField({ tags: [...new Set(e.target.value.split(',').map((x) => x.trim()).filter(Boolean))].slice(0, 8) })} />
        </div>
      </div>
      {errCount > 0 && <p className="mb-3 flex items-center gap-2 rounded-xl bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-300"><AlertTriangle className="h-4 w-4" />{t.editor.issues(errCount)}</p>}

      {unchecked > 0 ? (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-300" role="status" data-testid="ai-review">
          <Sparkles className="h-4 w-4 shrink-0" /><span className="min-w-0 flex-1"><b>{t.ux.aiUnchecked(unchecked)}</b> · {t.ux.aiReviewHint}</span>
          <button className="btn btn-ghost btn-sm" onClick={() => markChecked(questions.map((q) => q.id))}>{t.ux.aiCheckAll}</button>
        </div>
      ) : aiBanner && (
        <div className="mb-3 flex items-start gap-3 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-300" role="status">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0" /><span className="flex-1">{t.ai.banner}</span>
          <button className="text-xs font-bold underline" onClick={() => setAiBanner(false)}>{t.app.close}</button>
        </div>
      )}
      <div className="mb-4"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'questions', label: `${t.admin.editorTabs.questions} (${questions.length})`, icon: ListChecks, badge: errCount }, { value: 'settings', label: t.admin.editorTabs.settings, icon: Settings2 }]} /></div>

      {tab === 'settings' ? <SettingsForm s={quiz.settings} onChange={setSettings} maxPlayersCap={admin.plan.selfServe ? admin.plan.players : undefined} /> : (
      <div className="grid gap-4 lg:grid-cols-[300px_1fr_280px]">
        <QuestionList questions={questions} sel={sel} errors={errors} onSelect={setSel} onReorder={reorder} onAdd={addQ} onDup={dupQ} onDel={delQ} onCopy={setCopying} />
        {current ? (
          <>
            <div className="flex min-w-0 flex-col gap-3">
              {current.aiReview && (
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-200" data-testid="ai-check-q">
                  <Sparkles className="h-4 w-4 shrink-0" /><span className="min-w-0 flex-1">{t.ux.aiCheckQ}</span>
                  <button className="btn btn-primary btn-sm" onClick={() => markChecked([current.id])}><Check />{t.ux.aiChecked}</button>
                </div>
              )}
              <QuestionEditor q={current} errors={errors.get(current.id) ?? []} onChange={updateQ} />
            </div>
            <QuestionSettings q={current} onChange={updateQ} />
          </>
        ) : (
          <div className="card col-span-2 p-10 text-center text-muted">{t.editor.noQuestion}</div>
        )}
      </div>
      )}

      <CopyQuestionModal q={copying} currentQuizId={quiz.id} onClose={() => setCopying(null)} />
      <Modal open={showPreview && !!current} onClose={() => setShowPreview(false)} title={t.editor.preview}>
        {current && <PhonePreview q={current} shuffle={quiz.settings.shuffleOptions} />}
      </Modal>
    </div>
  )
}

function SortRow({ q, i, active, hasErr, onSelect, onDup, onDel, onCopy }: { q: Question; i: number; active: boolean; hasErr: boolean; onSelect: () => void; onDup: () => void; onDel: () => void; onCopy: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: q.id })
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : undefined }}
      className={`group flex items-center gap-2 rounded-xl border bg-panel p-2 transition ${active ? 'border-brand shadow-[0_0_0_3px_rgba(232,32,42,.12)]' : 'border-line hover:border-line-strong'} ${isDragging ? 'shadow-xl' : ''}`}>
      <button className="cursor-grab touch-none text-muted" {...attributes} {...listeners} aria-label="↕"><GripVertical className="h-4 w-4" /></button>
      <button className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={onSelect}>
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${active ? 'text-[#fff]' : 'bg-surface text-muted'}`} style={active ? { background: 'var(--grad)' } : undefined}>{i + 1}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{q.text || '—'}</span>
          <span className="text-[11px] text-muted">{TYPE_ICON[q.type]} {t.types[q.type]}{q.type !== 'slide' ? ` · ${q.timeLimit}s` : ''}</span>
        </span>
        {q.aiReview && !hasErr && <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300" title={t.ux.aiCheckQ}>AI ?</span>}
        {hasErr && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-red-500" aria-label="!" />}
      </button>
      <div className="hidden gap-1 group-hover:flex">
        <button className="rounded-lg p-1.5 text-muted hover:bg-surface" onClick={onDup} title={t.editor.duplicate}><Copy className="h-4 w-4" /></button>
        <button className="rounded-lg p-1.5 text-muted hover:bg-surface" onClick={onCopy} title={t.copyQ.button}><FolderInput className="h-4 w-4" /></button>
        <button className="rounded-lg p-1.5 text-red-300 hover:bg-red-500/10" onClick={onDel} title={t.editor.delete}><Trash2 className="h-4 w-4" /></button>
      </div>
    </li>
  )
}

function QuestionList({ questions, sel, errors, onSelect, onReorder, onAdd, onDup, onDel, onCopy }: {
  questions: Question[]; sel: string | null; errors: Map<string, string[]>; onSelect: (id: string) => void; onReorder: (a: number, b: number) => void
  onAdd: (t?: QuestionType) => void; onDup: (q: Question) => void; onDel: (q: Question) => void; onCopy: (q: Question) => void
}) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const [type, setType] = useState<QuestionType>('single')
  const onEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return
    onReorder(questions.findIndex((q) => q.id === e.active.id), questions.findIndex((q) => q.id === e.over!.id))
  }
  return (
    <aside className="card flex max-h-[75dvh] flex-col gap-2 overflow-hidden p-3 lg:sticky lg:top-20">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onEnd}>
        <SortableContext items={questions.map((q) => q.id)} strategy={verticalListSortingStrategy}>
          <ol className="scrollbar-thin flex flex-col gap-1.5 overflow-auto p-0.5">
            {questions.map((q, i) => (
              <SortRow key={q.id} q={q} i={i} active={q.id === sel} hasErr={(errors.get(q.id) ?? []).length > 0} onSelect={() => onSelect(q.id)} onDup={() => onDup(q)} onDel={() => onDel(q)} onCopy={() => onCopy(q)} />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      <div className="flex gap-2">
        <select className="input min-h-11 flex-1 py-1 text-sm" value={type} onChange={(e) => setType(e.target.value as QuestionType)} aria-label={t.editor.type}>
          <TypeOptions />
        </select>
        <button className="btn btn-primary btn-icon min-h-11 w-11" title={t.editor.addQuestion} onClick={() => onAdd(type)}><Plus /></button>
      </div>
      <NewTypesHint />
    </aside>
  )
}

function QuestionEditor({ q, errors, onChange }: { q: Question; errors: string[]; onChange: (q: Question) => void }) {
  const [imgErr, setImgErr] = useState(false)
  const [imgBusy, setImgBusy] = useState(false)
  const [showUrl, setShowUrl] = useState(false)
  const imgRef = useRef<HTMLInputElement>(null)
  const set = (patch: Partial<Question>) => onChange({ ...q, ...patch })
  const hasOptions = ['single', 'multi', 'truefalse', 'poll', 'order'].includes(q.type)
  const maxOpts = q.type === 'order' ? 5 : 6
  const setOpt = (id: string, text: string) => set({ options: q.options.map((o) => (o.id === id ? { ...o, text } : o)), ...(q.type === 'order' ? { correct: q.options.map((o) => o.id) } : {}) })
  const toggleCorrect = (id: string) => {
    if (q.type === 'single' || q.type === 'truefalse') set({ correct: [id] })
    else if (q.type === 'multi') set({ correct: q.correct.includes(id) ? q.correct.filter((c) => c !== id) : [...q.correct, id] })
  }
  const addOpt = () => {
    const o = { id: uid6(), text: '' }
    const options = [...q.options, o]
    set({ options, ...(q.type === 'order' ? { correct: options.map((x) => x.id) } : {}) })
  }
  const delOpt = (id: string) => {
    const options = q.options.filter((o) => o.id !== id)
    set({ options, correct: q.type === 'order' ? options.map((x) => x.id) : q.correct.filter((c) => c !== id) })
  }
  return (
    <section className="card flex flex-col gap-4 p-4 sm:p-5">
      <div>
        <label className="label" htmlFor="qtext">{q.type === 'slide' ? t.editor.title : t.editor.questionText}</label>
        <textarea id="qtext" className="input text-lg" rows={2} maxLength={200} value={q.text} onChange={(e) => set({ text: e.target.value })} />
        <div className="text-right text-xs text-slate-400">{q.text.length} / 200</div>
      </div>
      <div>
        <span className="label">{t.image.upload}</span>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-soft" disabled={imgBusy} onClick={() => imgRef.current?.click()}><ImageUp />{imgBusy ? t.image.processing : t.image.upload}</button>
          {showUrl || q.imageUrl?.startsWith('http')
            ? <input id="qimg" className="input min-w-48 flex-1" aria-label={t.editor.imageUrl} placeholder="https://…" value={q.imageUrl?.startsWith('data:') ? '' : q.imageUrl ?? ''} onChange={(e) => { setImgErr(false); set({ imageUrl: e.target.value || undefined }) }} />
            : <button type="button" className="text-sm font-semibold text-muted underline hover:text-fg" onClick={() => setShowUrl(true)}>{t.ux.pasteLink}</button>}
          {q.imageUrl && <button type="button" className="btn btn-ghost-dark btn-icon" title={t.image.remove} onClick={() => set({ imageUrl: undefined })}><X /></button>}
          <input ref={imgRef} type="file" accept="image/*" className="hidden" onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = ''
            if (!f) return
            setImgBusy(true); setImgErr(false)
            try { set({ imageUrl: await compressImage(f) }) } catch { setImgErr(true) } finally { setImgBusy(false) }
          }} />
        </div>
        {q.imageUrl && /^(https:\/\/|data:image\/)/.test(q.imageUrl) && (
          imgErr ? <p className="mt-1 text-sm text-red-300">{t.editor.imageBad}</p>
            : <img src={q.imageUrl} alt="" onError={() => setImgErr(true)} className="mt-2 max-h-40 rounded-xl object-contain" />
        )}
      </div>

      {hasOptions && (
        <div>
          <span className="label">{t.editor.options}</span>
          {q.type === 'order' && <p className="mb-2 text-sm text-muted">{t.editor.orderHint}</p>}
          <div className="grid gap-2 sm:grid-cols-2">
            {q.options.map((o, i) => {
              const ok = q.correct.includes(o.id)
              const canMark = q.type === 'single' || q.type === 'multi' || q.type === 'truefalse'
              return (
                <div key={o.id} className={`flex items-center gap-2 rounded-2xl p-2 shadow-sm transition ${canMark ? (ok ? 'ring-4 ring-green-400 ring-offset-2 ring-offset-[var(--panel)]' : 'opacity-80') : ''}`} style={{ background: TILE_COLORS[i % 6] }}>
                  <Shape i={i} size={22} />
                  {q.type === 'order' && <span className="font-display text-[#fff]">{i + 1}.</span>}
                  <input className="input min-h-10 flex-1 py-1" aria-label={t.editor.option(i + 1)} placeholder={t.editor.option(i + 1)} value={o.text} maxLength={90} disabled={q.type === 'truefalse'} onChange={(e) => setOpt(o.id, e.target.value)} />
                  {canMark && (
                    <button type="button" onClick={() => toggleCorrect(o.id)} aria-pressed={ok} title={ok ? t.ux.unmark : t.ux.markCorrect} aria-label={ok ? t.ux.unmark : t.ux.markCorrect}
                      className={`flex h-10 shrink-0 items-center justify-center gap-1 rounded-full text-sm font-black transition ${ok ? 'min-w-10 bg-[#fff] px-2.5 text-[#047857] shadow' : 'w-10 border-2 border-dashed border-[#fff]/60 text-[#fff]/60 hover:border-[#fff] hover:text-[#fff]'}`}>
                      <Check className="h-4 w-4" strokeWidth={3} />{ok && <span className="hidden 2xl:inline">{t.ux.correct}</span>}
                    </button>
                  )}
                  {q.type !== 'truefalse' && q.options.length > 2 && (
                    <button type="button" onClick={() => delOpt(o.id)} className="shrink-0 px-1 text-white/80 hover:text-white" aria-label={t.app.delete}>✕</button>
                  )}
                </div>
              )
            })}
          </div>
          {q.type !== 'truefalse' && q.options.length < maxOpts && <button type="button" className="btn btn-ghost-dark mt-2 min-h-10" onClick={addOpt}>{t.editor.addOption}</button>}
        </div>
      )}

      {q.type === 'type' && (
        <div>
          <span className="label">{t.editor.accepted}</span>
          <div className="flex flex-col gap-2">
            {(q.accepted ?? ['']).map((a, i) => (
              <div key={i} className="flex gap-2">
                <input className="input" value={a} maxLength={60} onChange={(e) => set({ accepted: (q.accepted ?? []).map((x, k) => (k === i ? e.target.value : x)) })} />
                {(q.accepted ?? []).length > 1 && <button type="button" className="btn btn-danger min-h-10 px-3" onClick={() => set({ accepted: (q.accepted ?? []).filter((_, k) => k !== i) })}>✕</button>}
              </div>
            ))}
          </div>
          {(q.accepted ?? []).length < 4 && <button type="button" className="btn btn-ghost-dark mt-2 min-h-10" onClick={() => set({ accepted: [...(q.accepted ?? []), ''] })}>{t.editor.addAccepted}</button>}
          <div className="mt-2"><Toggle checked={!!q.softMatch} onChange={(v) => set({ softMatch: v })} label={t.editor.softMatch} /></div>
        </div>
      )}

      {q.type === 'slider' && q.slider && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {(['min', 'max', 'step', 'answer', 'tolerance'] as const).map((k) => (
            <div key={k}>
              <label className="label">{{ min: t.editor.sliderMin, max: t.editor.sliderMax, step: t.editor.sliderStep, answer: t.editor.sliderAnswer, tolerance: t.editor.sliderTolerance }[k]}</label>
              <input type="number" className="input" value={q.slider![k]} onChange={(e) => set({ slider: { ...q.slider!, [k]: Number(e.target.value) } })} />
            </div>
          ))}
        </div>
      )}

      {q.type === 'slide' && <p className="text-sm text-muted">{t.editor.slideHint}</p>}

      {q.type === 'match' && (
        <div>
          <span className="label">{t.editor.pairs}</span>
          <p className="mb-2 text-sm text-muted">{t.editor.pairsHint}</p>
          <div className="flex flex-col gap-2">
            {q.options.map((o, i) => (
              <div key={o.id} className="flex items-center gap-2">
                <span className="w-6 text-center font-display font-black text-muted">{i + 1}</span>
                <input className="input min-h-10 flex-1 py-1" aria-label={t.editor.pairLeft(i + 1)} placeholder={t.editor.pairLeft(i + 1)} value={o.text} maxLength={60} onChange={(e) => set({ options: q.options.map((x) => (x.id === o.id ? { ...x, text: e.target.value } : x)) })} />
                <span className="text-muted" aria-hidden>⇄</span>
                <input className="input min-h-10 flex-1 py-1" aria-label={t.editor.pairRight(i + 1)} placeholder={t.editor.pairRight(i + 1)} value={o.pair ?? ''} maxLength={60} onChange={(e) => set({ options: q.options.map((x) => (x.id === o.id ? { ...x, pair: e.target.value } : x)) })} />
                {q.options.length > 2 && <button type="button" className="px-1 text-red-300" aria-label={t.app.delete} onClick={() => set({ options: q.options.filter((x) => x.id !== o.id) })}>✕</button>}
              </div>
            ))}
          </div>
          {q.options.length < 6 && <button type="button" className="btn btn-ghost-dark mt-2 min-h-10" onClick={() => set({ options: [...q.options, { id: uid6(), text: '', pair: '' }] })}>{t.editor.addPair}</button>}
        </div>
      )}

      {q.type === 'fill' && (() => {
        const { display, answers } = parseBlanks(q.text)
        return (
          <div className="rounded-xl bg-surface p-3 text-sm">
            <p className="text-muted">{t.editor.fillHint}</p>
            <p className="mt-2"><b>{t.editor.fillPreview}:</b> {display || '—'}</p>
            {answers.length > 0 && <p className="mt-1 text-muted">{answers.map((a, i) => `${i + 1}) ${a.join(' / ')}`).join(' · ')}</p>}
          </div>
        )
      })()}

      {q.type === 'hotspot' && (
        <HotspotEditor q={q} onChange={(h) => set({ hotspot: h })} />
      )}

      <div>
        <label className="label" htmlFor="qexp">{t.editor.explanation}</label>
        <textarea id="qexp" className="input" rows={2} maxLength={300} value={q.explanation ?? ''} onChange={(e) => set({ explanation: e.target.value || undefined })} />
        <div className="text-right text-xs text-slate-400">{(q.explanation ?? '').length} / 300</div>
      </div>

      {errors.length > 0 && (
        <ul className="rounded-xl bg-red-500/10 p-3 text-sm font-bold text-red-300">{errors.map((e) => <li key={e}>⚠ {e}</li>)}</ul>
      )}
    </section>
  )
}

/** Şəkil üzərində düzgün sahəni seçmək: şəklə klik → mərkəz, sürgü → radius. */
function HotspotEditor({ q, onChange }: { q: Question; onChange: (h: NonNullable<Question['hotspot']>) => void }) {
  const h = q.hotspot ?? { x: 50, y: 50, r: 10 }
  if (!q.imageUrl) return <p className="rounded-xl bg-amber-500/10 p-3 text-sm font-semibold text-amber-300">{t.editor.errors.needImage}</p>
  return (
    <div>
      <span className="label">{t.editor.hotspotArea}</span>
      <p className="mb-2 text-sm text-muted">{t.editor.hotspotHint}</p>
      <div className="relative inline-block max-w-full cursor-crosshair select-none overflow-hidden rounded-xl"
        onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onChange({ ...h, x: Math.round(((e.clientX - r.left) / r.width) * 1000) / 10, y: Math.round(((e.clientY - r.top) / r.height) * 1000) / 10 }) }}>
        <img src={q.imageUrl} alt="" className="block max-h-80 max-w-full" draggable={false} />
        <span className="pointer-events-none absolute rounded-full border-4 border-green-500 bg-green-400/30"
          style={{ left: `${h.x}%`, top: `${h.y}%`, width: `${h.r * 2}%`, aspectRatio: '1', transform: 'translate(-50%, -50%)' }} />
      </div>
      <label className="label mt-2" htmlFor="hsr">{t.editor.hotspotRadius}: {h.r}%</label>
      <input id="hsr" type="range" min={3} max={30} value={h.r} onChange={(e) => onChange({ ...h, r: Number(e.target.value) })} className="w-full" />
    </div>
  )
}

/** Yeni sual növləri haqqında qısa qeyd + plan nişanı (kilidlidirsə). */
function NewTypesHint() {
  const admin = useAdmin()
  if (hasFeature(admin.plan.tier, 'premiumTypes')) return null
  return (
    <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
      {t.editor.newTypes}
      {!hasFeature(admin.plan.tier, 'newTypes') && <PremiumBadge feature="newTypes" />}
      <PremiumBadge feature="premiumTypes" />
    </p>
  )
}

function QuestionSettings({ q, onChange }: { q: Question; onChange: (q: Question) => void }) {
  return (
    <aside className="card flex h-fit flex-col gap-4 p-4 lg:sticky lg:top-20">
      <h3 className="text-lg">{t.editor.questionSettings}</h3>
      <div>
        <label className="label" htmlFor="qtype">{t.editor.type}</label>
        <select id="qtype" className="input" value={q.type} onChange={(e) => onChange(convertType(q, e.target.value as QuestionType))}>
          <TypeOptions />
        </select>
      </div>
      {q.type !== 'slide' && (
        <>
          <div>
            <label className="label" htmlFor="qtime">{t.editor.time}</label>
            <select id="qtime" className="input" value={q.timeLimit} onChange={(e) => onChange({ ...q, timeLimit: Number(e.target.value) })}>
              {TIME_OPTIONS.map((s) => <option key={s} value={s}>{t.editor.sec(s)}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="qpts">{t.editor.points}</label>
            <select id="qpts" className="input" value={q.points} onChange={(e) => onChange({ ...q, points: e.target.value as Question['points'] })}>
              {(['standard', 'double', 'none'] as const).map((p) => <option key={p} value={p}>{t.pointsModes[p]}</option>)}
            </select>
          </div>
        </>
      )}
      {['single', 'multi', 'poll'].includes(q.type) && (
        <div>
          <label className="label" htmlFor="qsh">{t.editor.shuffle}</label>
          <select id="qsh" className="input" value={q.shuffleOptions === undefined ? 'inherit' : q.shuffleOptions ? 'on' : 'off'}
            onChange={(e) => onChange({ ...q, shuffleOptions: e.target.value === 'inherit' ? undefined : e.target.value === 'on' })}>
            <option value="inherit">{t.editor.shuffleInherit}</option>
            <option value="on">{t.settings.on}</option>
            <option value="off">{t.settings.off}</option>
          </select>
        </div>
      )}
    </aside>
  )
}

function CopyQuestionModal({ q, currentQuizId, onClose }: { q: Question | null; currentQuizId: string; onClose: () => void }) {
  const admin = useOutletContext<AdminState>()
  const [list, setList] = useState<{ id: string; title: string; coverEmoji: string }[] | null>(null)
  const [msg, setMsg] = useState('')
  // yalnız redaktə hüququ olan quizlərə köçürmək olar
  useEffect(() => { if (q) { setMsg(''); void listQuizzes(scopeUid(admin), admin.perms.library, orgScope(admin)).then((l) => setList(l.filter((x) => x.id !== currentQuizId && canManage(admin, x.ownerUid)))) } }, [q, currentQuizId, admin])
  return (
    <Modal open={!!q} onClose={onClose} title={t.copyQ.title}>
      <p className="mb-3 text-sm text-muted">{t.copyQ.pick}</p>
      {!list ? <Spinner /> : list.length === 0 ? <p className="text-sm text-muted">{t.copyQ.none}</p> : (
        <ul className="scrollbar-thin flex max-h-80 flex-col gap-1 overflow-auto">
          {list.map((x) => (
            <li key={x.id}><button className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-surface" onClick={async () => { if (q) { try { setMsg(t.copyQ.done(await copyQuestionTo(x.id, q))) } catch { setMsg(t.app.error) } } }}>
              <span className="text-2xl">{x.coverEmoji}</span><span className="text-sm font-semibold">{x.title}</span></button></li>
          ))}
        </ul>
      )}
      {msg && <p className="mt-3 text-sm font-semibold text-ok">{msg}</p>}
    </Modal>
  )
}

function PhonePreview({ q, shuffle }: { q: Question; shuffle: boolean }) {
  const pub = useMemo(() => toPublic(q, { shuffleOptions: shuffle } as QuizSettings), [q, shuffle])
  return (
    <div className="mx-auto w-[300px] rounded-[2.5rem] border-[10px] border-slate-900 bg-night p-3 text-[#fff] shadow-2xl" style={{ backgroundImage: 'radial-gradient(20rem 16rem at 110% -10%, rgba(255,122,26,.3), transparent 60%), radial-gradient(20rem 16rem at -10% 110%, rgba(232,32,42,.3), transparent 60%)' }}>
      <div className="flex min-h-[520px] flex-col gap-3">
        <div className="text-center text-xs opacity-70">{t.types[q.type]} · {t.editor.sec(q.timeLimit)}</div>
        <h3 className="text-center text-lg leading-snug">{q.text || '—'}</h3>
        {q.imageUrl && <img src={q.imageUrl} alt="" className="mx-auto max-h-28 rounded-xl object-contain" />}
        {q.type === 'slide' ? <p className="text-center text-sm opacity-90">{q.explanation}</p> : (
          <div className="mt-auto"><QuestionInput q={pub} uid="preview" disabled={false} onSubmit={() => {}} /></div>
        )}
      </div>
    </div>
  )
}

/** Birgə redaktə: həmmüəlliflərin e-poçtları (yalnız sahib idarə edir; Təlimçi planı). */
function CoEditors({ quizId, initial, onChange }: { quizId: string; initial: string[]; onChange: (e: string[]) => void }) {
  const F = t.folders
  const allowed = useFeature('sharedEdit')
  const [open, setOpen] = useState(false)
  const [list, setList] = useState(initial)
  const [email, setEmail] = useState('')
  const [err, setErr] = useState('')
  const save = async (next: string[]) => { await setQuizEditors(quizId, next); setList(next); onChange(next) }
  const add = async () => {
    const e = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return setErr(F.badEmail)
    setErr(''); setEmail(''); await save([...new Set([...list, e])])
  }
  return (
    <>
      <button className="btn btn-ghost-dark" onClick={() => setOpen(true)} title={F.share}><Users />{list.length > 0 ? list.length : ''}{!allowed && <PremiumBadge feature="sharedEdit" compact />}</button>
      <Modal open={open} onClose={() => setOpen(false)} title={F.shareTitle}>
        {!allowed ? <LockedCard feature="sharedEdit" title={F.share} /> : (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted">{F.shareHint}</p>
            <div className="flex gap-2">
              <input className="input flex-1" type="email" placeholder={F.emailPh} value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void add() }} aria-label={F.emailPh} />
              <button className="btn btn-primary" onClick={() => void add()}>{F.add}</button>
            </div>
            {err && <p className="text-sm text-red-300" role="alert">{err}</p>}
            {list.length === 0 ? <p className="text-sm text-muted">{F.none}</p> : (
              <ul className="flex flex-col gap-1.5">{list.map((e) => (
                <li key={e} className="flex items-center gap-2 rounded-xl bg-surface px-3 py-2 text-sm"><span className="min-w-0 flex-1 truncate">{e}</span>
                  <button className="text-xs font-semibold text-red-300" onClick={() => void save(list.filter((x) => x !== e))}>{F.remove}</button></li>
              ))}</ul>
            )}
          </div>
        )}
      </Modal>
    </>
  )
}

/** Moderasiya problemlərini insan dilində göstərir. */
function issueText(i: ModIssue) {
  const M = t.mod
  const w = i.where.match(/^q(\d+)(?:\.(option)(\d+)|\.(explanation)|\.(answer))?$/)
  const where = w
    ? [M.where.q(Number(w[1])), w[2] ? M.where.option(Number(w[3])) : w[4] ? M.where.explanation : w[5] ? M.where.answer : ''].filter(Boolean).join(', ')
    : (M.where as Record<string, unknown>)[i.where] as string ?? i.where
  const what = i.code === 'quality' ? (M.quality[i.match ?? ''] ?? M.codes.quality) : M.codes[i.code]
  return { where, what, match: i.code === 'quality' ? '' : i.match ?? '' }
}

/** İctimai et (tələbə kataloqu): avtomatik məzmun yoxlaması, şəkilli quizlər admin təsdiqinə, kateqoriya və çətinlik. */
function PublishButton({ quizId, author, trusted }: { quizId: string; author: string; trusted: boolean }) {
  const [meta, setMeta] = useState<Awaited<ReturnType<typeof catalogMeta>> | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [issues, setIssues] = useState<ModIssue[]>([])
  const [category, setCategory] = useState('')
  const [level, setLevel] = useState<'easy' | 'medium' | 'hard'>('medium')
  const [unlisted, setUnlisted] = useState(false)
  useEffect(() => { void catalogMeta(quizId).then((m) => { setMeta(m); if (m?.category) setCategory(m.category); if (m?.level) setLevel(m.level); setUnlisted(!!m?.unlisted) }) }, [quizId])
  if (meta === undefined) return null
  const on = !!meta
  const pub = async () => {
    if (!on && !(await confirmDialog({ title: t.mod.confirm }))) return
    setBusy(true); setErr(''); setIssues([])
    try {
      const status = await publishToCatalog(quizId, author, { category, level }, { trusted, unlisted })
      setMeta({ category, level, status, hidden: false, unlisted })
    } catch (e) {
      if (e instanceof ModerationError) setIssues(e.issues)
      else if ((e as Error).message === 'no-scored') setErr(t.acct.noScored)
      else if ((e as { code?: string }).code === 'permission-denied' && meta?.hidden) setErr(t.mod.hiddenHint)
      else setErr(t.app.error)
    } finally { setBusy(false) }
  }
  return (
    <span className="relative flex flex-wrap items-center gap-1">
      <select className="input h-10 w-auto py-0 text-sm" value={category} onChange={(e) => setCategory(e.target.value)} aria-label={t.acct.category}>
        <option value="">{t.acct.category}…</option>
        {az.acct.categories.map((c) => <option key={c} value={c}>{catLabel(c)}</option>)}
      </select>
      <select className="input h-10 w-auto py-0 text-sm" value={level} onChange={(e) => setLevel(e.target.value as typeof level)} aria-label={t.acct.difficulty}>
        {(['easy', 'medium', 'hard'] as const).map((l) => <option key={l} value={l}>{t.acct.levelsQ[l]}</option>)}
      </select>
      <label className="flex items-center gap-1.5 text-xs font-semibold text-muted" title={t.mod.unlistedHint}>
        <input type="checkbox" checked={unlisted} onChange={(e) => setUnlisted(e.target.checked)} />{t.mod.unlisted}
      </label>
      <button className={`btn ${on ? 'btn-secondary text-green-300' : 'btn-ghost-dark'}`} title={err || t.acct.publishHint} disabled={busy} onClick={() => void pub()}>
        <BookOpenCheck />{on ? t.acct.update : t.mod.makePublic}
      </button>
      {meta?.hidden ? <span className="rounded-full bg-red-500/10 px-2 py-1 text-xs font-semibold text-red-300" title={t.mod.hiddenHint}>{t.mod.hidden}</span>
        : meta?.status === 'review' ? <span className="rounded-full bg-amber-500/10 px-2 py-1 text-xs font-semibold text-amber-300" title={t.mod.reviewHint}>{t.mod.review}</span>
        : on ? <span className="rounded-full bg-green-500/10 px-2 py-1 text-xs font-semibold text-green-300">{t.mod.publicNow}</span> : null}
      {on && <button className="btn btn-ghost-dark btn-icon text-red-300" title={t.acct.unpublish} aria-label={t.acct.unpublish} disabled={busy}
        onClick={async () => { if ((await confirmDialog({ title: `${t.acct.unpublish}?`, danger: true }))) { setBusy(true); void unpublish(quizId).then(() => setMeta(null)).finally(() => setBusy(false)) } }}><X /></button>}
      {err && <span className="text-xs font-semibold text-red-300" role="alert">{err}</span>}
      {issues.length > 0 && (
        <div role="alert" className="absolute right-0 top-12 z-40 w-[min(92vw,26rem)] rounded-2xl border border-red-500/25 bg-panel p-4 text-left text-sm text-ink shadow-xl">
          <div className="mb-2 flex items-start justify-between gap-2">
            <strong className="text-red-300">{t.mod.title}</strong>
            <button className="btn btn-ghost-dark btn-icon -m-1" aria-label={t.app.close} onClick={() => setIssues([])}><X /></button>
          </div>
          <ul className="max-h-72 space-y-2 overflow-auto">
            {issues.map((i, k) => { const x = issueText(i); return (
              <li key={k} className="rounded-xl bg-red-500/10 px-3 py-2">
                <div className="font-semibold">{x.where}</div>
                <div className="text-muted">{x.what}{x.match && <> — «<span className="font-mono">{x.match}</span>»</>}</div>
              </li>
            ) })}
          </ul>
        </div>
      )}
    </span>
  )
}

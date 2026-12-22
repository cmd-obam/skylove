import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import DailyQtHero from '@/components/dailyQt/DailyQtHero'
import BoardRichEditor from '@/components/board/editor/BoardRichEditor'
import BoardThumbnailField from '@/components/board/BoardThumbnailField'
import Modal from '@/components/common/Modal'
import { DAILY_QT_PATH, dailyQtDetailPath } from '@/data/dailyQt'
import { NEW_TESTAMENT_BOOKS, OLD_TESTAMENT_BOOKS } from '@/data/bibleBooks'
import { useAuth } from '@/contexts/AuthContext'
import { useUnsavedLeaveGuard } from '@/hooks/useUnsavedLeaveGuard'
import { useDailyQtAccess } from '@/hooks/useDailyQtAccess'
import {
  createDailyQtPost,
  fetchDailyQtFeaturedPost,
  fetchDailyQtPost,
  updateDailyQtPost,
} from '@/services/dailyQt/posts'
import { createDailyQtSignedUrl, uploadDailyQtImage } from '@/services/dailyQt/storage'
import { getPublicDisplayName } from '@/utils/getPublicDisplayName'
import {
  getKoreaDateString,
  isoToKoreaDateTimeParts,
  koreaDateTimeToIso,
} from '@/utils/koreaDateTime'
import {
  DAILY_QT_TEMPLATE_HTML,
  DAILY_QT_TEMPLATE_SECTION_TYPES,
  DEFAULT_DAILY_QT_TEMPLATE_SECTIONS,
  buildDailyQtTemplateHtml,
  createDailyQtTemplateSection,
  extractDailyQtTemplateHtml,
  hydrateDailyQtHtml,
  isDailyQtHtmlEmpty,
  normalizeDailyQtTemplateSections,
  sanitizeDailyQtHtml,
} from '@/utils/dailyQtHtml'
import { findQtScriptureSlots, hasFilledQtScripture, validateScriptureInput } from '@/utils/dailyQtScripture'
import { resizeThumbnailFile } from '@/utils/resizeImageFile'
import './DailyQt.css'

function draftKey(userId, postId) {
  return `daily-qt-autosave:${userId || 'guest'}:${postId || 'new'}`
}

function customTemplateKey(userId) {
  return `daily-qt-custom-template:${userId || 'guest'}`
}

function readCustomTemplate(userId) {
  try {
    const raw = window.localStorage.getItem(customTemplateKey(userId))
    if (!raw) {
      return null
    }
    const parsed = JSON.parse(raw)
    const sections = normalizeDailyQtTemplateSections(parsed?.sections)
    const html = buildDailyQtTemplateHtml(sections)
    return html ? { sections, html } : null
  } catch {
    return null
  }
}

function readDraft(key) {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function nextDayFiveAm() {
  const today = getKoreaDateString()
  const [year, month, day] = today.split('-').map(Number)
  const next = new Date(Date.UTC(year, month - 1, day + 1))
  return {
    date: `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`,
    time: '05:00',
  }
}

function isPastSchedule(date, time) {
  const iso = koreaDateTimeToIso(date, time)
  if (!iso) {
    return true
  }
  return new Date(iso).getTime() <= Date.now()
}

function DailyQtWritePage({ mode = 'create' }) {
  const navigate = useNavigate()
  const { id } = useParams()
  const { profile, user, effectiveUserId } = useAuth()
  const { canWrite, loading: accessLoading, status: accessStatus } = useDailyQtAccess()
  const isEdit = mode === 'edit'
  const postId = useMemo(() => (isEdit ? id : crypto.randomUUID()), [id, isEdit])
  const userId = effectiveUserId ?? user?.id ?? 'guest'
  const storageKey = draftKey(userId, isEdit ? id : 'new')
  const scheduleDefault = useMemo(() => nextDayFiveAm(), [])
  const [title, setTitle] = useState('')
  const [qtDate, setQtDate] = useState(getKoreaDateString())
  const [content, setContent] = useState('')
  const [thumbnail, setThumbnail] = useState(null)
  const [status, setStatus] = useState('published')
  const [scheduleDate, setScheduleDate] = useState(scheduleDefault.date)
  const [scheduleTime, setScheduleTime] = useState(scheduleDefault.time)
  const [previousPost, setPreviousPost] = useState(null)
  const [loading, setLoading] = useState(isEdit)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [autosaveAt, setAutosaveAt] = useState('')
  const [restoreDraft, setRestoreDraft] = useState(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewMode, setPreviewMode] = useState('desktop')
  const [insertChoiceOpen, setInsertChoiceOpen] = useState(false)
  const [pendingTemplate, setPendingTemplate] = useState('')
  const [scripture, setScripture] = useState({ book: '', chapter: '', verse: '', text: '' })
  const [scriptureErrors, setScriptureErrors] = useState({})
  const [scriptureMessage, setScriptureMessage] = useState('')
  const [scriptureChoiceOpen, setScriptureChoiceOpen] = useState(false)
  const [pendingScripture, setPendingScripture] = useState(null)
  const [templateBuilderOpen, setTemplateBuilderOpen] = useState(false)
  const [templateSections, setTemplateSections] = useState(() => (
    DEFAULT_DAILY_QT_TEMPLATE_SECTIONS.map((section) => ({ ...section }))
  ))
  const [savedTemplate, setSavedTemplate] = useState(null)
  const [templateMessage, setTemplateMessage] = useState('')
  const editorRef = useRef(null)
  const baselineRef = useRef('')
  const readyRef = useRef(false)

  const [hydrated, setHydrated] = useState(false)
  const snapshot = JSON.stringify({ title, qtDate, content, status, scheduleDate, scheduleTime, thumbnail: Boolean(thumbnail) })
  const isDirty = hydrated && !restoreDraft && snapshot !== baselineRef.current
  const titleMissing = !title.trim()
  const bodyMissing = isDailyQtHtmlEmpty(content)
  const scheduleInvalid = status === 'scheduled' && isPastSchedule(scheduleDate, scheduleTime)
  const canSubmit = !saving && !titleMissing && !bodyMissing && Boolean(qtDate) && !scheduleInvalid

  const {
    isLeaveModalOpen,
    cancelLeave,
    confirmLeave,
    allowNavigation,
    requestNavigation,
  } = useUnsavedLeaveGuard({ isDirty })

  useEffect(() => {
    document.title = `${isEdit ? '일일 큐티 수정' : '일일 큐티 작성'} | 하늘사랑교회`
    return () => {
      document.title = '하늘사랑교회'
    }
  }, [isEdit])

  useEffect(() => {
    let cancelled = false

    async function load() {
      if (isEdit) {
        const result = await fetchDailyQtPost(id)
        if (cancelled) return
        if (!result.success || !result.post) {
          setMessage(result.message || '게시글을 찾을 수 없습니다.')
          setLoading(false)
          return
        }

        const post = result.post
        setPreviousPost(post)
        setTitle(post.title)
        setQtDate(post.qtDate)
        setStatus(post.status === 'draft' ? 'published' : post.status)
        setContent(await hydrateDailyQtHtml(post.content, createDailyQtSignedUrl))
        if (post.publishedAt && post.status === 'scheduled') {
          const parts = isoToKoreaDateTimeParts(post.publishedAt)
          setScheduleDate(parts.date)
          setScheduleTime(parts.time)
        }
        if (post.thumbnailPath) {
          const url = await createDailyQtSignedUrl(post.thumbnailPath)
          setThumbnail({ file: null, previewUrl: url, existingUrl: url, existingPath: post.thumbnailPath })
        }
      }

      const saved = readDraft(storageKey)
      if (saved?.content || saved?.title) {
        setRestoreDraft(saved)
      }

      setSavedTemplate(readCustomTemplate(userId))

      setLoading(false)
      readyRef.current = true
      setHydrated(true)
    }

    load()
    return () => {
      cancelled = true
    }
  }, [id, isEdit, storageKey, userId])

  useEffect(() => {
    if (!hydrated || restoreDraft || baselineRef.current) {
      return undefined
    }

    baselineRef.current = snapshot
    return undefined
  }, [hydrated, restoreDraft, snapshot])

  useEffect(() => {
    if (!readyRef.current || loading || !isDirty || restoreDraft) {
      return undefined
    }

    const timer = window.setTimeout(() => {
      const payload = {
        title,
        qtDate,
        content,
        status,
        scheduleDate,
        scheduleTime,
        savedAt: new Date().toISOString(),
      }
      window.localStorage.setItem(storageKey, JSON.stringify(payload))
      setAutosaveAt(payload.savedAt)
    }, 800)

    return () => window.clearTimeout(timer)
  }, [content, isDirty, loading, qtDate, restoreDraft, scheduleDate, scheduleTime, status, storageKey, title])

  const handleEditorReady = useCallback((editor) => {
    editorRef.current = editor
  }, [])

  const applyTemplate = (html, place) => {
    const editor = editorRef.current
    if (!editor) {
      setContent((current) => `${current || ''}${html}`)
      return
    }

    if (isDailyQtHtmlEmpty(editor.getHTML()) || place === 'replace') {
      editor.commands.setContent(html)
    } else if (place === 'end') {
      editor.chain().focus('end').insertContent(html).run()
    } else {
      editor.chain().focus().insertContent(html).run()
    }
    setContent(editor.getHTML())
  }

  const requestTemplate = (html) => {
    if (isDailyQtHtmlEmpty(content)) {
      applyTemplate(html, 'replace')
      return
    }
    setPendingTemplate(html)
    setInsertChoiceOpen(true)
  }

  const openTemplateBuilder = () => {
    const saved = readCustomTemplate(userId)
    setTemplateSections(
      saved?.sections
        || DEFAULT_DAILY_QT_TEMPLATE_SECTIONS.map((section) => ({ ...section })),
    )
    setTemplateMessage('')
    setTemplateBuilderOpen(true)
  }

  const updateTemplateSection = (id, patch) => {
    setTemplateSections((current) => current.map((section) => (
      section.id === id ? { ...section, ...patch } : section
    )))
  }

  const moveTemplateSection = (index, delta) => {
    setTemplateSections((current) => {
      const target = index + delta
      if (target < 0 || target >= current.length) {
        return current
      }
      const next = [...current]
      const [moved] = next.splice(index, 1)
      next.splice(target, 0, moved)
      return next
    })
  }

  const saveCustomTemplate = () => {
    const sections = normalizeDailyQtTemplateSections(templateSections)
    const html = buildDailyQtTemplateHtml(sections)
    if (!html) {
      setTemplateMessage('양식에 넣을 항목을 하나 이상 남겨 주세요.')
      return ''
    }
    window.localStorage.setItem(customTemplateKey(userId), JSON.stringify({ sections }))
    setSavedTemplate({ sections, html })
    setTemplateSections(sections)
    setTemplateMessage('만든 양식을 저장했습니다.')
    return html
  }

  const insertCustomTemplate = () => {
    const html = saveCustomTemplate()
    if (!html) {
      return
    }
    setTemplateBuilderOpen(false)
    requestTemplate(html)
  }

  const loadRecentTemplate = async () => {
    const result = await fetchDailyQtFeaturedPost()
    if (!result.success || !result.post?.content) {
      setMessage('불러올 최근 큐티가 없습니다.')
      return
    }
    requestTemplate(extractDailyQtTemplateHtml(result.post.content))
  }

  const revealScripture = (reference) => {
    const editor = editorRef.current
    const block = [...(editor?.view?.dom?.querySelectorAll('blockquote.daily-qt-scripture') || [])]
      .find((element) => element.getAttribute('data-reference') === reference)
    if (!block) {
      return
    }
    block.scrollIntoView({ block: 'center', behavior: 'smooth' })
    block.classList.add('is-qt-scripture-flash')
    window.setTimeout(() => block.classList.remove('is-qt-scripture-flash'), 1500)
  }

  const applyScripture = (value, mode) => {
    const editor = editorRef.current
    setScriptureMessage('')
    if (!editor) {
      setScriptureMessage('본문 편집기를 불러오지 못했습니다.')
      return
    }

    const inserted = editor.chain().focus().insertQtScripture({ ...value, mode }).run()
    const html = editor.getHTML()
    const applied = inserted && html.includes(`data-reference="${value.reference}"`) && editor.getText().includes(value.text.split('\n')[0])
    setContent(html)
    if (!applied) {
      setScriptureMessage('성경 구절을 본문에 넣지 못했습니다.')
      return
    }

    setScriptureMessage('성경 구절이 본문에 추가되었습니다.')
    window.requestAnimationFrame(() => revealScripture(value.reference))
  }

  const insertScripture = () => {
    const checked = validateScriptureInput(scripture)
    setScriptureErrors(checked.errors)
    setScriptureMessage('')
    if (!checked.ok) {
      return
    }

    const editor = editorRef.current
    if (editor && hasFilledQtScripture(editor.state.doc)) {
      const emptySlot = findQtScriptureSlots(editor.state.doc).some((slot) => slot.empty)
      if (!emptySlot) {
        setPendingScripture(checked.value)
        setScriptureChoiceOpen(true)
        return
      }
    }

    applyScripture(checked.value, 'fill')
  }

  const save = async (nextStatus) => {
    if (saving) return

    if (!title.trim() || !qtDate || isDailyQtHtmlEmpty(content)) {
      setMessage('제목과 본문을 입력해 주세요.')
      return
    }

    let publishedAt = null
    if (nextStatus === 'published') {
      publishedAt = new Date().toISOString()
    } else if (nextStatus === 'scheduled') {
      publishedAt = koreaDateTimeToIso(scheduleDate, scheduleTime)
      if (!publishedAt || isPastSchedule(scheduleDate, scheduleTime)) {
        setMessage('예약 공개 시간은 현재 시각 이후여야 합니다.')
        return
      }
    }

    setSaving(true)
    setMessage('')

    let thumbnailPath = thumbnail ? (thumbnail.existingPath || previousPost?.thumbnailPath || null) : null
    if (thumbnail?.file) {
      const resized = await resizeThumbnailFile(thumbnail.file)
      const uploaded = await uploadDailyQtImage(postId, resized)
      if (!uploaded.success) {
        setSaving(false)
        setMessage(uploaded.message)
        return
      }
      thumbnailPath = uploaded.path
    }

    const payload = {
      id: postId,
      title: title.trim(),
      content,
      thumbnailPath,
      qtDate,
      status: nextStatus,
      publishedAt,
    }

    const result = isEdit
      ? await updateDailyQtPost(postId, payload, previousPost)
      : await createDailyQtPost(payload)

    setSaving(false)
    if (!result.success) {
      setMessage(result.message)
      return
    }

    window.localStorage.removeItem(storageKey)
    allowNavigation()
    if (nextStatus === 'draft' || nextStatus === 'scheduled') {
      navigate(DAILY_QT_PATH)
      return
    }
    navigate(dailyQtDetailPath(result.post.id))
  }

  const previewThumb = thumbnail?.previewUrl || thumbnail?.existingUrl || ''
  const previewHtml = sanitizeDailyQtHtml(content)

  if ((accessLoading || accessStatus === 'checking') && !canWrite) {
    return (
      <div className="daily-qt-page">
        <DailyQtHero />
        <div className="daily-qt-shell">
          <section className="daily-qt-card">
            <p className="daily-qt-empty">작성 권한을 확인하는 중입니다.</p>
          </section>
        </div>
      </div>
    )
  }

  if (!canWrite && accessStatus !== 'revalidating') {
    return (
      <div className="daily-qt-page">
        <DailyQtHero />
        <div className="daily-qt-shell">
          <section className="daily-qt-card">
            <h1 className="daily-qt-section-title">일일 큐티 작성</h1>
            <p className="daily-qt-notice">일일 큐티는 회원이 읽을 수 있습니다. 글 작성, 수정, 삭제는 최고관리자와 담임목사만 할 수 있습니다.</p>
            <div className="daily-qt-form__actions">
              <Link to={DAILY_QT_PATH} className="daily-qt-secondary-button">목록으로</Link>
            </div>
          </section>
        </div>
      </div>
    )
  }

  return (
    <div className="daily-qt-page">
      <DailyQtHero />
      <div className="daily-qt-shell">
        <section className="daily-qt-card">
          <h1 className="daily-qt-section-title">{isEdit ? '일일 큐티 수정' : '일일 큐티 작성'}</h1>
          <p className="daily-qt-help">
            임시저장한 글은 <Link to={DAILY_QT_PATH}>일일 큐티 목록</Link>의 임시저장 · 예약 게시글에서 이어 쓸 수 있습니다.
          </p>
          {loading ? (
            <p className="daily-qt-empty">게시글을 불러오는 중입니다.</p>
          ) : (
            <form
              className="daily-qt-form"
              onSubmit={(event) => {
                event.preventDefault()
                save(status === 'scheduled' ? 'scheduled' : 'published')
              }}
            >
              <label>
                게시글 제목 <span className="daily-qt-required">필수</span>
                <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} />
              </label>
              {titleMissing ? <p className="daily-qt-field-error">제목을 입력해 주세요.</p> : null}

              <div className="daily-qt-form__row">
                <label>
                  큐티 날짜
                  <input type="date" value={qtDate} onChange={(event) => setQtDate(event.target.value)} />
                </label>
                <label>
                  작성자
                  <input value={getPublicDisplayName(profile)} readOnly />
                </label>
              </div>

              <div>
                <p className="daily-qt-section-title">대표 이미지</p>
                <p className="daily-qt-help">대표 이미지는 목록과 상세 화면 맨 위에 보이는 사진입니다. 본문 이미지는 아래 편집기에서 넣습니다. 자동 임시저장에는 대표 이미지 파일이 포함되지 않습니다.</p>
                <BoardThumbnailField value={thumbnail} onChange={setThumbnail} disabled={saving} />
              </div>

              <div className="daily-qt-template-actions">
                <button type="button" className="daily-qt-secondary-button" onClick={() => requestTemplate(DAILY_QT_TEMPLATE_HTML)}>
                  큐티 기본 양식 넣기
                </button>
                <button type="button" className="daily-qt-secondary-button" onClick={loadRecentTemplate}>
                  최근 큐티 양식 불러오기
                </button>
                <button type="button" className="daily-qt-secondary-button" onClick={openTemplateBuilder}>
                  큐티 양식 만들기
                </button>
                {savedTemplate?.html ? (
                  <button type="button" className="daily-qt-secondary-button" onClick={() => requestTemplate(savedTemplate.html)}>
                    만든 양식 넣기
                  </button>
                ) : null}
              </div>

              <div className="daily-qt-scripture-form">
                <p className="daily-qt-section-title">성경 구절 블록</p>
                <div className="daily-qt-scripture-form__ref">
                  <label>
                    성경
                    <select
                      value={scripture.book}
                      onChange={(event) => setScripture((current) => ({ ...current, book: event.target.value }))}
                    >
                      <option value="">성경 선택</option>
                      <optgroup label="구약성경">
                        {OLD_TESTAMENT_BOOKS.map((book) => (
                          <option key={book.name} value={book.name}>{book.name}</option>
                        ))}
                      </optgroup>
                      <optgroup label="신약성경">
                        {NEW_TESTAMENT_BOOKS.map((book) => (
                          <option key={book.name} value={book.name}>{book.name}</option>
                        ))}
                      </optgroup>
                    </select>
                    {scriptureErrors.book ? <span className="daily-qt-field-error">{scriptureErrors.book}</span> : null}
                  </label>
                  <label>
                    장
                    <input
                      inputMode="numeric"
                      value={scripture.chapter}
                      onChange={(event) => setScripture((current) => ({ ...current, chapter: event.target.value }))}
                    />
                    {scriptureErrors.chapter ? <span className="daily-qt-field-error">{scriptureErrors.chapter}</span> : null}
                  </label>
                  <label>
                    절
                    <input
                      value={scripture.verse}
                      onChange={(event) => setScripture((current) => ({ ...current, verse: event.target.value }))}
                    />
                    {scriptureErrors.verse ? <span className="daily-qt-field-error">{scriptureErrors.verse}</span> : null}
                  </label>
                </div>
                <label>
                  본문
                  <textarea
                    rows={3}
                    value={scripture.text}
                    onChange={(event) => setScripture((current) => ({ ...current, text: event.target.value }))}
                  />
                  {scriptureErrors.text ? <span className="daily-qt-field-error">{scriptureErrors.text}</span> : null}
                </label>
                <button type="button" className="daily-qt-secondary-button" onClick={insertScripture}>
                  성경 구절 넣기
                </button>
                {scriptureMessage ? <p className="daily-qt-notice">{scriptureMessage}</p> : null}
              </div>

              <div>
                <p className="daily-qt-section-title">
                  게시글 본문 <span className="daily-qt-required">필수</span>
                </p>
                {bodyMissing ? <p className="daily-qt-field-error">본문을 입력해 주세요. 빈 문단만 있으면 등록할 수 없습니다.</p> : null}
                <BoardRichEditor
                  value={content}
                  onChange={setContent}
                  disabled={saving}
                  stickyToolbar
                  showCharacterCount
                  placeholder="말씀과 묵상을 자유롭게 작성해 주세요."
                  onUploadImage={(file) => uploadDailyQtImage(postId, file)}
                  onEditorReady={handleEditorReady}
                />
              </div>

              <fieldset className="daily-qt-status">
                <legend>공개 상태</legend>
                <label>
                  <input type="radio" name="daily-qt-status" checked={status === 'published'} onChange={() => setStatus('published')} />
                  즉시 공개
                </label>
                <label>
                  <input type="radio" name="daily-qt-status" checked={status === 'scheduled'} onChange={() => setStatus('scheduled')} />
                  예약 공개
                </label>
              </fieldset>
              {status === 'scheduled' ? (
                <div className="daily-qt-form__row">
                  <label>
                    예약 공개 날짜
                    <input type="date" value={scheduleDate} onChange={(event) => setScheduleDate(event.target.value)} />
                  </label>
                  <label>
                    예약 공개 시간
                    <input type="time" value={scheduleTime} onChange={(event) => setScheduleTime(event.target.value)} />
                  </label>
                </div>
              ) : null}
              {scheduleInvalid ? <p className="daily-qt-field-error">예약 공개 시간이 현재보다 이전이거나 같습니다. 현재 시각 이후로 선택해 주세요.</p> : null}
              {autosaveAt ? (
                <p className="daily-qt-autosave">
                  마지막 자동 저장 {new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(autosaveAt))}
                </p>
              ) : null}
              {message ? <p className="daily-qt-notice">{message}</p> : null}
              <div className="daily-qt-form__actions">
                <button type="submit" className="daily-qt-primary-button" disabled={!canSubmit}>
                  {saving ? '저장 중...' : '등록하기'}
                </button>
                <button type="button" className="daily-qt-secondary-button" disabled={saving || titleMissing || bodyMissing} onClick={() => save('draft')}>
                  임시저장
                </button>
                <button type="button" className="daily-qt-secondary-button" onClick={() => setPreviewOpen(true)}>
                  미리보기
                </button>
                <button
                  type="button"
                  className="daily-qt-secondary-button"
                  onClick={() => requestNavigation(isEdit ? dailyQtDetailPath(postId) : DAILY_QT_PATH)}
                >
                  취소
                </button>
              </div>
            </form>
          )}
        </section>
      </div>

      <Modal isOpen={isLeaveModalOpen} title="저장되지 않은 내용" onClose={cancelLeave}>
        <p>저장되지 않은 내용이 사라집니다. 페이지를 나가시겠습니까?</p>
        <div className="daily-qt-form__actions">
          <button type="button" className="daily-qt-secondary-button" onClick={cancelLeave}>계속 작성</button>
          <button type="button" className="daily-qt-primary-button" onClick={confirmLeave}>나가기</button>
        </div>
      </Modal>

      <Modal isOpen={Boolean(restoreDraft)} title="자동 임시저장 복원" onClose={() => setRestoreDraft(null)}>
        <p>이전에 작성하던 내용이 있습니다. 복원할까요? 대표 이미지는 복원되지 않습니다.</p>
        <div className="daily-qt-form__actions">
          <button
            type="button"
            className="daily-qt-secondary-button"
            onClick={() => {
              window.localStorage.removeItem(storageKey)
              setRestoreDraft(null)
            }}
          >
            새로 작성
          </button>
          <button
            type="button"
            className="daily-qt-primary-button"
            onClick={() => {
              setTitle(restoreDraft.title || '')
              setQtDate(restoreDraft.qtDate || getKoreaDateString())
              setContent(restoreDraft.content || '')
              setStatus(restoreDraft.status === 'scheduled' ? 'scheduled' : 'published')
              setScheduleDate(restoreDraft.scheduleDate || scheduleDefault.date)
              setScheduleTime(restoreDraft.scheduleTime || scheduleDefault.time)
              setAutosaveAt(restoreDraft.savedAt || '')
              setRestoreDraft(null)
            }}
          >
            복원
          </button>
        </div>
      </Modal>

      <Modal isOpen={templateBuilderOpen} title="큐티 양식 만들기" onClose={() => setTemplateBuilderOpen(false)}>
        <p className="daily-qt-help">항목 이름과 순서를 정해 양식을 만듭니다. 저장한 양식은 이 브라우저에만 남고, 본문 내용은 넣지 않습니다.</p>
        <div className="daily-qt-template-builder">
          {templateSections.map((section, index) => (
            <div key={section.id} className="daily-qt-template-builder__row">
              <label>
                종류
                <select
                  value={section.type}
                  onChange={(event) => updateTemplateSection(section.id, { type: event.target.value })}
                >
                  {DAILY_QT_TEMPLATE_SECTION_TYPES.map((item) => (
                    <option key={item.value} value={item.value}>{item.label}</option>
                  ))}
                </select>
              </label>
              {section.type === 'heading' || section.type === 'scripture' ? (
                <label>
                  항목 이름
                  <input
                    value={section.title}
                    maxLength={80}
                    onChange={(event) => updateTemplateSection(section.id, { title: event.target.value })}
                  />
                </label>
              ) : (
                <p className="daily-qt-help">{section.type === 'quote' ? '빈 인용문' : section.type === 'divider' ? '구분선' : '빈 문단'}</p>
              )}
              <div className="daily-qt-template-builder__controls">
                <button type="button" className="daily-qt-secondary-button" onClick={() => moveTemplateSection(index, -1)} disabled={index === 0}>
                  위로
                </button>
                <button type="button" className="daily-qt-secondary-button" onClick={() => moveTemplateSection(index, 1)} disabled={index === templateSections.length - 1}>
                  아래로
                </button>
                <button
                  type="button"
                  className="daily-qt-secondary-button"
                  onClick={() => setTemplateSections((current) => current.filter((item) => item.id !== section.id))}
                  disabled={templateSections.length <= 1}
                >
                  삭제
                </button>
              </div>
            </div>
          ))}
        </div>
        <div className="daily-qt-template-actions">
          <button
            type="button"
            className="daily-qt-secondary-button"
            onClick={() => setTemplateSections((current) => [...current, createDailyQtTemplateSection('heading')])}
          >
            항목 추가
          </button>
          <button
            type="button"
            className="daily-qt-secondary-button"
            onClick={() => {
              setTemplateSections(DEFAULT_DAILY_QT_TEMPLATE_SECTIONS.map((section) => ({ ...section })))
              setTemplateMessage('기본 양식 항목으로 되돌렸습니다.')
            }}
          >
            기본 항목으로 되돌리기
          </button>
        </div>
        <div className="daily-qt-template-preview">
          <p className="daily-qt-section-title">양식 미리보기</p>
          <div
            className="daily-qt-detail__content"
            dangerouslySetInnerHTML={{ __html: sanitizeDailyQtHtml(buildDailyQtTemplateHtml(templateSections)) }}
          />
        </div>
        {templateMessage ? <p className="daily-qt-notice">{templateMessage}</p> : null}
        <div className="daily-qt-form__actions">
          <button type="button" className="daily-qt-secondary-button" onClick={saveCustomTemplate}>
            양식 저장
          </button>
          <button type="button" className="daily-qt-primary-button" onClick={insertCustomTemplate}>
            저장하고 본문에 넣기
          </button>
        </div>
      </Modal>

      <Modal isOpen={scriptureChoiceOpen} title="기존 성경 구절이 있습니다." onClose={() => setScriptureChoiceOpen(false)}>
        <p>기존 성경 구절이 있습니다.</p>
        <div className="daily-qt-form__actions">
          <button
            type="button"
            className="daily-qt-primary-button"
            onClick={() => {
              applyScripture(pendingScripture, 'replace')
              setScriptureChoiceOpen(false)
            }}
          >
            기존 구절 교체
          </button>
          <button
            type="button"
            className="daily-qt-secondary-button"
            onClick={() => {
              applyScripture(pendingScripture, 'append')
              setScriptureChoiceOpen(false)
            }}
          >
            구절 추가
          </button>
          <button type="button" className="daily-qt-secondary-button" onClick={() => setScriptureChoiceOpen(false)}>
            취소
          </button>
        </div>
      </Modal>

      <Modal isOpen={insertChoiceOpen} title="양식 넣기" onClose={() => setInsertChoiceOpen(false)}>
        <p>이미 작성한 본문이 있습니다. 덮어쓰지 않고 어디에 넣을지 선택해 주세요.</p>
        <div className="daily-qt-form__actions">
          <button type="button" className="daily-qt-secondary-button" onClick={() => { applyTemplate(pendingTemplate, 'cursor'); setInsertChoiceOpen(false) }}>
            커서 위치에 넣기
          </button>
          <button type="button" className="daily-qt-primary-button" onClick={() => { applyTemplate(pendingTemplate, 'end'); setInsertChoiceOpen(false) }}>
            본문 끝에 추가
          </button>
        </div>
      </Modal>

      <Modal isOpen={previewOpen} title="미리보기" onClose={() => setPreviewOpen(false)}>
        <div className="daily-qt-preview-toggle">
          <button type="button" className={previewMode === 'desktop' ? 'daily-qt-primary-button' : 'daily-qt-secondary-button'} onClick={() => setPreviewMode('desktop')}>
            데스크톱
          </button>
          <button type="button" className={previewMode === 'mobile' ? 'daily-qt-primary-button' : 'daily-qt-secondary-button'} onClick={() => setPreviewMode('mobile')}>
            모바일
          </button>
        </div>
        <article className={`daily-qt-preview daily-qt-preview--${previewMode}`}>
          <h1 className="daily-qt-detail__title">{title || '제목 없음'}</h1>
          <div className="daily-qt-detail__meta">
            <span>큐티 날짜 {qtDate}</span>
            <span>작성자 {getPublicDisplayName(profile)}</span>
          </div>
          {previewThumb ? <img className="daily-qt-detail__thumb" src={previewThumb} alt="" /> : null}
          <div className="daily-qt-detail__content" dangerouslySetInnerHTML={{ __html: previewHtml }} />
        </article>
      </Modal>
    </div>
  )
}

export function DailyQtEditPage() {
  return <DailyQtWritePage mode="edit" />
}

export default DailyQtWritePage

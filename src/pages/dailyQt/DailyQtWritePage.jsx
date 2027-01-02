import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import DailyQtHero from '@/components/dailyQt/DailyQtHero'
import BoardRichEditor from '@/components/board/editor/BoardRichEditor'
import { DAILY_QT_EDITOR_FEATURES } from '@/components/board/editor/boardEditorFeatures'
import BoardThumbnailField from '@/components/board/BoardThumbnailField'
import Modal from '@/components/common/Modal'
import { DAILY_QT_PATH, dailyQtDetailPath } from '@/data/dailyQt'
import { useAuth } from '@/contexts/AuthContext'
import { useUnsavedLeaveGuard } from '@/hooks/useUnsavedLeaveGuard'
import { useDailyQtAccess } from '@/hooks/useDailyQtAccess'
import {
  createDailyQtPost,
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
  hydrateDailyQtHtml,
  isDailyQtHtmlEmpty,
  sanitizeDailyQtHtml,
} from '@/utils/dailyQtHtml'
import { resizeThumbnailFile } from '@/utils/resizeImageFile'
import './DailyQt.css'

const MEDITATION_IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp'

function draftKey(userId, postId) {
  return `daily-qt-autosave:${userId || 'guest'}:${postId || 'new'}`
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

function validateMeditationImage(file) {
  const type = String(file?.type || '').toLowerCase()
  const name = String(file?.name || '').toLowerCase()
  const allowed = type === 'image/jpeg' || type === 'image/png' || type === 'image/webp'
    || /\.(jpe?g|png|webp)$/.test(name)
  if (!allowed) {
    return { success: false, message: 'JPG, JPEG, PNG, WEBP 이미지만 등록할 수 있습니다.' }
  }
  if (file.size > 25 * 1024 * 1024) {
    return { success: false, message: '이미지 용량은 25MB 이하여야 합니다.' }
  }
  return { success: true }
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
  const [scriptureText, setScriptureText] = useState('')
  const [imageDescription, setImageDescription] = useState('')
  const [content, setContent] = useState('')
  const [thumbnail, setThumbnail] = useState(null)
  const [status, setStatus] = useState('published')
  const [scheduleDate, setScheduleDate] = useState(scheduleDefault.date)
  const [scheduleTime, setScheduleTime] = useState(scheduleDefault.time)
  const [previousPost, setPreviousPost] = useState(null)
  const [loading, setLoading] = useState(isEdit)
  const [saving, setSaving] = useState(false)
  const [uploadStatus, setUploadStatus] = useState('')
  const [message, setMessage] = useState('')
  const [autosaveAt, setAutosaveAt] = useState('')
  const [restoreDraft, setRestoreDraft] = useState(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewMode, setPreviewMode] = useState('desktop')
  const editorRef = useRef(null)
  const scriptureRef = useRef(null)
  const baselineRef = useRef('')
  const readyRef = useRef(false)
  const [hydrated, setHydrated] = useState(false)
  const snapshot = JSON.stringify({
    title,
    qtDate,
    scriptureText,
    imageDescription,
    content,
    status,
    scheduleDate,
    scheduleTime,
    thumbnail: Boolean(thumbnail),
  })
  const isDirty = hydrated && !restoreDraft && snapshot !== baselineRef.current
  const titleMissing = !title.trim()
  const scriptureMissing = !scriptureText.trim()
  const bodyMissing = isDailyQtHtmlEmpty(content)
  const requireScripture = !isEdit || Boolean(previousPost?.scriptureText)
  const scheduleInvalid = status === 'scheduled' && isPastSchedule(scheduleDate, scheduleTime)
  const canSubmit = !saving && !titleMissing && !bodyMissing && Boolean(qtDate) && !scheduleInvalid
    && (!requireScripture || !scriptureMissing)

  const {
    isLeaveModalOpen,
    cancelLeave,
    confirmLeave,
    allowNavigation,
    requestNavigation,
  } = useUnsavedLeaveGuard({ isDirty })

  useEffect(() => {
    document.title = `${isEdit ? '매일 묵상 수정' : '매일 묵상 작성'} | 하늘사랑교회`
    return () => {
      document.title = '하늘사랑교회'
    }
  }, [isEdit])

  useEffect(() => {
    const field = scriptureRef.current
    if (!field) {
      return
    }
    field.style.height = 'auto'
    field.style.height = `${field.scrollHeight}px`
  }, [scriptureText, hydrated])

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
        setScriptureText(post.scriptureText || '')
        setImageDescription(post.imageDescription || '')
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
      if (saved?.content || saved?.title || saved?.scriptureText || saved?.imageDescription) {
        setRestoreDraft(saved)
      }

      setLoading(false)
      readyRef.current = true
      setHydrated(true)
    }

    load()
    return () => {
      cancelled = true
    }
  }, [id, isEdit, storageKey])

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
        scriptureText,
        imageDescription,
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
  }, [content, imageDescription, isDirty, loading, qtDate, restoreDraft, scheduleDate, scheduleTime, scriptureText, status, storageKey, title])

  const handleEditorReady = useCallback((editor) => {
    editorRef.current = editor
  }, [])

  const save = async (nextStatus) => {
    if (saving) return

    if (nextStatus !== 'draft' && (!title.trim() || !qtDate || isDailyQtHtmlEmpty(content) || (requireScripture && !scriptureText.trim()))) {
      setMessage(requireScripture ? '제목, 성경 말씀, 묵상 내용을 입력해 주세요.' : '제목과 묵상 내용을 입력해 주세요.')
      return
    }

    if (!qtDate) {
      setMessage('묵상 날짜를 선택해 주세요.')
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
    setUploadStatus('')

    let thumbnailPath = thumbnail ? (thumbnail.existingPath || previousPost?.thumbnailPath || null) : null
    if (thumbnail?.file) {
      setUploadStatus('대표 이미지를 올리는 중입니다.')
      const resized = await resizeThumbnailFile(thumbnail.file)
      const uploaded = await uploadDailyQtImage(postId, resized)
      if (!uploaded.success) {
        setSaving(false)
        setUploadStatus('')
        setMessage(uploaded.message || '대표 이미지 업로드에 실패했습니다.')
        return
      }
      thumbnailPath = uploaded.path
      setUploadStatus('대표 이미지를 올렸습니다.')
    }

    const payload = {
      id: postId,
      title: title.trim(),
      content,
      scriptureText,
      imageDescription,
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
            <h1 className="daily-qt-section-title">매일 묵상 작성</h1>
            <p className="daily-qt-notice">매일 묵상 글은 담임목사와 최고관리자만 작성하고 수정할 수 있습니다.</p>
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
          <h1 className="daily-qt-section-title">{isEdit ? '매일 묵상 수정' : '매일 묵상 작성'}</h1>
          <p className="daily-qt-help">
            임시저장한 글은 <Link to={DAILY_QT_PATH}>매일 묵상 목록</Link>의 임시저장 · 예약 게시글에서 이어 쓸 수 있습니다.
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
                제목 <span className="daily-qt-required">필수</span>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={200}
                  placeholder="묵상 제목을 입력해주세요."
                />
              </label>
              {titleMissing ? <p className="daily-qt-field-error">제목을 입력해 주세요.</p> : null}

              <div className="daily-qt-form__row">
                <label>
                  묵상 날짜
                  <input type="date" value={qtDate} onChange={(event) => setQtDate(event.target.value)} />
                </label>
                <label>
                  작성자
                  <input value={getPublicDisplayName(profile)} readOnly />
                </label>
              </div>

              <div>
                <p className="daily-qt-section-title">대표 이미지</p>
                <p className="daily-qt-help">게시글마다 대표 이미지 1장을 등록할 수 있습니다. 등록하지 않아도 됩니다.</p>
                <BoardThumbnailField
                  value={thumbnail}
                  onChange={setThumbnail}
                  disabled={saving}
                  accept={MEDITATION_IMAGE_ACCEPT}
                  validateFile={validateMeditationImage}
                  label="대표 이미지"
                  hint="JPG, JPEG, PNG, WEBP 파일 1장을 선택하거나 끌어다 놓으세요."
                />
                {uploadStatus ? <p className="daily-qt-help">{uploadStatus}</p> : null}
              </div>

              <label>
                이미지 설명 (선택)
                <textarea
                  className="daily-qt-image-description-input"
                  rows={5}
                  value={imageDescription}
                  onChange={(event) => setImageDescription(event.target.value)}
                  placeholder="이미지에 대한 설명을 입력해주세요."
                />
              </label>

              <label>
                성경 말씀 {requireScripture ? <span className="daily-qt-required">필수</span> : null}
                <textarea
                  ref={scriptureRef}
                  className="daily-qt-scripture-input"
                  rows={4}
                  value={scriptureText}
                  onChange={(event) => setScriptureText(event.target.value)}
                  placeholder={'시편 23편 1절\n여호와는 나의 목자시니 내게 부족함이 없으리로다.'}
                />
              </label>

              <div>
                <p className="daily-qt-section-title">
                  묵상 내용 <span className="daily-qt-required">필수</span>
                </p>
                {bodyMissing ? <p className="daily-qt-field-error">묵상 내용을 입력해 주세요.</p> : null}
                <BoardRichEditor
                  value={content}
                  onChange={setContent}
                  disabled={saving}
                  stickyToolbar
                  showCharacterCount
                  hideMediaTools
                  features={DAILY_QT_EDITOR_FEATURES}
                  sanitizeHtml={sanitizeDailyQtHtml}
                  placeholder="오늘의 묵상 내용을 작성해주세요."
                  onEditorReady={handleEditorReady}
                />
              </div>

              <fieldset className="daily-qt-status">
                <legend>게시 설정</legend>
                <label>
                  <input type="radio" name="daily-qt-status" checked={status === 'published'} onChange={() => setStatus('published')} />
                  즉시 게시
                </label>
                <label>
                  <input type="radio" name="daily-qt-status" checked={status === 'scheduled'} onChange={() => setStatus('scheduled')} />
                  예약 게시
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
                <button type="button" className="daily-qt-secondary-button" onClick={() => setPreviewOpen(true)}>
                  미리보기
                </button>
                <button type="button" className="daily-qt-secondary-button" disabled={saving} onClick={() => save('draft')}>
                  임시저장
                </button>
                <button type="submit" className="daily-qt-primary-button" disabled={!canSubmit}>
                  {saving ? '저장 중...' : isEdit ? '수정하기' : '등록하기'}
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
        <p>작성 중인 내용이 있습니다. 저장하지 않고 이동하시겠습니까?</p>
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
              setScriptureText(restoreDraft.scriptureText || '')
              setImageDescription(restoreDraft.imageDescription || '')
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
          <p className="daily-qt-detail__meta">
            <span>{getPublicDisplayName(profile)}</span>
            <span>묵상 날짜 {qtDate}</span>
          </p>
          {previewThumb ? (
            <figure className="daily-qt-detail__figure">
              <img className="daily-qt-detail__thumb" src={previewThumb} alt="대표 이미지" />
              {imageDescription.trim() ? (
                <figcaption className="daily-qt-image-description">{imageDescription}</figcaption>
              ) : null}
            </figure>
          ) : null}
          {scriptureText.trim() ? <blockquote className="daily-qt-scripture-text">{scriptureText}</blockquote> : null}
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

import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import DailyQtHero from '@/components/dailyQt/DailyQtHero'
import BoardRichEditor from '@/components/board/editor/BoardRichEditor'
import BoardThumbnailField from '@/components/board/BoardThumbnailField'
import { DAILY_QT_PATH, dailyQtDetailPath } from '@/data/dailyQt'
import { useAuth } from '@/contexts/AuthContext'
import {
  createDailyQtPost,
  fetchDailyQtPost,
  updateDailyQtPost,
} from '@/services/dailyQt/posts'
import { createDailyQtSignedUrl, uploadDailyQtImage } from '@/services/dailyQt/storage'
import { getPublicDisplayName } from '@/utils/getPublicDisplayName'
import {
  getKoreaDateString,
  isScheduleInFuture,
  isoToKoreaDateTimeParts,
  koreaDateTimeToIso,
} from '@/utils/koreaDateTime'
import { hydrateDailyQtHtml, isDailyQtHtmlEmpty } from '@/utils/dailyQtHtml'
import { resizeThumbnailFile } from '@/utils/resizeImageFile'
import './DailyQt.css'

function DailyQtWritePage({ mode = 'create' }) {
  const navigate = useNavigate()
  const { id } = useParams()
  const { profile } = useAuth()
  const isEdit = mode === 'edit'
  const postId = useMemo(() => (isEdit ? id : crypto.randomUUID()), [id, isEdit])
  const [title, setTitle] = useState('')
  const [qtDate, setQtDate] = useState(getKoreaDateString())
  const [content, setContent] = useState('')
  const [thumbnail, setThumbnail] = useState(null)
  const [status, setStatus] = useState('published')
  const [scheduleDate, setScheduleDate] = useState(getKoreaDateString())
  const [scheduleTime, setScheduleTime] = useState('09:00')
  const [previousPost, setPreviousPost] = useState(null)
  const [loading, setLoading] = useState(isEdit)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!isEdit) {
      return undefined
    }

    let cancelled = false

    async function load() {
      const result = await fetchDailyQtPost(id)
      if (cancelled) {
        return
      }

      if (!result.success || !result.post) {
        setMessage(result.message || '게시글을 찾을 수 없습니다.')
        setLoading(false)
        return
      }

      const post = result.post
      setPreviousPost(post)
      setTitle(post.title)
      setQtDate(post.qtDate)
      setStatus(post.status)
      setContent(await hydrateDailyQtHtml(post.content, createDailyQtSignedUrl))

      if (post.publishedAt && post.status === 'scheduled') {
        const parts = isoToKoreaDateTimeParts(post.publishedAt)
        setScheduleDate(parts.date)
        setScheduleTime(parts.time)
      }

      if (post.thumbnailPath) {
        const url = await createDailyQtSignedUrl(post.thumbnailPath)
        setThumbnail({
          file: null,
          previewUrl: url,
          existingUrl: url,
          existingPath: post.thumbnailPath,
        })
      }

      setLoading(false)
    }

    load()

    return () => {
      cancelled = true
    }
  }, [id, isEdit])

  const save = async (nextStatus) => {
    if (saving) {
      return
    }

    const trimmedTitle = title.trim()
    if (!trimmedTitle || !qtDate || isDailyQtHtmlEmpty(content)) {
      setMessage('제목, 큐티 날짜, 본문을 입력해 주세요.')
      return
    }

    let publishedAt = null
    if (nextStatus === 'published') {
      publishedAt = new Date().toISOString()
    } else if (nextStatus === 'scheduled') {
      publishedAt = koreaDateTimeToIso(scheduleDate, scheduleTime)
      if (!publishedAt || !isScheduleInFuture(publishedAt)) {
        setMessage('예약 공개 일시는 현재 시각 이후로 선택해 주세요.')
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
      title: trimmedTitle,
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

    if (nextStatus === 'draft' || nextStatus === 'scheduled') {
      navigate(DAILY_QT_PATH)
      return
    }

    navigate(dailyQtDetailPath(result.post.id))
  }

  return (
    <div className="daily-qt-page">
      <DailyQtHero />
      <div className="daily-qt-shell">
        <section className="daily-qt-card">
          <h1 className="daily-qt-section-title">{isEdit ? '일일 큐티 수정' : '일일 큐티 작성'}</h1>
          {loading ? (
            <p className="daily-qt-empty">게시글을 불러오는 중입니다.</p>
          ) : (
            <form
              className="daily-qt-form"
              onSubmit={(event) => {
                event.preventDefault()
                save(status === 'draft' ? 'published' : status)
              }}
            >
              <label>
                게시글 제목
                <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} />
              </label>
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
                <BoardThumbnailField value={thumbnail} onChange={setThumbnail} disabled={saving} />
              </div>
              <div>
                <p className="daily-qt-section-title">게시글 본문</p>
                <BoardRichEditor
                  value={content}
                  onChange={setContent}
                  disabled={saving}
                  placeholder="말씀과 묵상을 자유롭게 작성해 주세요."
                  onUploadImage={(file) => uploadDailyQtImage(postId, file)}
                />
              </div>
              <fieldset className="daily-qt-status">
                <legend>공개 상태</legend>
                <label>
                  <input
                    type="radio"
                    name="daily-qt-status"
                    checked={status === 'published'}
                    onChange={() => setStatus('published')}
                  />
                  즉시 공개
                </label>
                <label>
                  <input
                    type="radio"
                    name="daily-qt-status"
                    checked={status === 'scheduled'}
                    onChange={() => setStatus('scheduled')}
                  />
                  예약 공개
                </label>
                <label>
                  <input
                    type="radio"
                    name="daily-qt-status"
                    checked={status === 'draft'}
                    onChange={() => setStatus('draft')}
                  />
                  임시저장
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
              {message ? <p className="daily-qt-notice">{message}</p> : null}
              <div className="daily-qt-form__actions">
                <button type="submit" className="daily-qt-primary-button" disabled={saving}>
                  {saving ? '저장 중...' : '등록하기'}
                </button>
                <button
                  type="button"
                  className="daily-qt-secondary-button"
                  disabled={saving}
                  onClick={() => save('draft')}
                >
                  임시저장
                </button>
                <Link to={isEdit ? dailyQtDetailPath(postId) : DAILY_QT_PATH} className="daily-qt-secondary-button">
                  취소
                </Link>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  )
}

export function DailyQtEditPage() {
  return <DailyQtWritePage mode="edit" />
}

export default DailyQtWritePage

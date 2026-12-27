import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import DailyQtHero from '@/components/dailyQt/DailyQtHero'
import Modal from '@/components/common/Modal'
import {
  DAILY_QT_PATH,
  dailyQtDetailPath,
  dailyQtEditPath,
} from '@/data/dailyQt'
import { useDailyQtAccess } from '@/hooks/useDailyQtAccess'
import {
  deleteDailyQtPost,
  fetchDailyQtAdjacent,
  fetchDailyQtPost,
  incrementDailyQtView,
  resolveDailyQtThumbnail,
} from '@/services/dailyQt/posts'
import { recordDailyQtParticipation } from '@/services/dailyQt/participants'
import { createDailyQtSignedUrl } from '@/services/dailyQt/storage'
import { hydrateDailyQtHtml } from '@/utils/dailyQtHtml'
import './DailyQt.css'

function formatQtDate(value) {
  if (!value) return ''
  const [year, month, day] = String(value).split('-')
  return year && month && day ? `${year}.${month}.${day}` : value
}

function DailyQtDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { canWrite } = useDailyQtAccess()
  const [post, setPost] = useState(null)
  const [html, setHtml] = useState('')
  const [thumbnail, setThumbnail] = useState(null)
  const [adjacent, setAdjacent] = useState({ prev: null, next: null })
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const fromQuery = searchParams.get('from')
  const listPath = fromQuery ? `${DAILY_QT_PATH}?${fromQuery}` : DAILY_QT_PATH

  useEffect(() => {
    document.title = `${post?.title ? `${post.title} | ` : ''}매일 묵상 | 하늘사랑교회`
    return () => {
      document.title = '하늘사랑교회'
    }
  }, [post?.title])

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      const result = await fetchDailyQtPost(id)

      if (cancelled) {
        return
      }

      if (!result.success || !result.post) {
        setPost(null)
        setMessage(result.message || '게시글을 찾을 수 없습니다.')
        setLoading(false)
        return
      }

      setPost(result.post)
      setMessage('')

      const isPublished =
        result.post.status === 'published' ||
        (result.post.status === 'scheduled' &&
          result.post.publishedAt &&
          new Date(result.post.publishedAt) <= new Date())

      const [image, hydrated, adjacentResult, viewResult] = await Promise.all([
        resolveDailyQtThumbnail(result.post),
        hydrateDailyQtHtml(result.post.content, createDailyQtSignedUrl),
        fetchDailyQtAdjacent(result.post),
        isPublished ? incrementDailyQtView(result.post.id) : Promise.resolve({ success: false }),
      ])

      if (cancelled) {
        return
      }

      setThumbnail(image)
      setHtml(hydrated)
      setAdjacent(adjacentResult)
      if (viewResult.success) {
        setPost((current) => current ? { ...current, viewCount: viewResult.viewCount } : current)
      }
      setLoading(false)

      if (isPublished) {
        await recordDailyQtParticipation(result.post.id)
      }
    }

    load()

    return () => {
      cancelled = true
    }
  }, [id])

  const handleDelete = async () => {
    if (!post || deleting) {
      return
    }

    setDeleting(true)
    const result = await deleteDailyQtPost(post)
    setDeleting(false)

    if (!result.success) {
      window.alert(result.message)
      return
    }

    setDeleteOpen(false)
    navigate(listPath)
  }

  return (
    <div className="daily-qt-page">
      <DailyQtHero />
      <div className="daily-qt-shell">
        <article className="daily-qt-card daily-qt-detail">
          {loading ? (
            <p className="daily-qt-empty">게시글을 불러오는 중입니다.</p>
          ) : !post ? (
            <p className="daily-qt-empty">{message}</p>
          ) : (
            <>
              <h1 className="daily-qt-detail__title">{post.title}</h1>
              <p className="daily-qt-detail__meta">
                <span>{post.authorName}</span>
                <span>묵상 날짜 {formatQtDate(post.qtDate)}</span>
                <span>조회수 {post.viewCount}</span>
              </p>
              {thumbnail ? (
                <figure className="daily-qt-detail__figure">
                  <img className="daily-qt-detail__thumb" src={thumbnail} alt={`${post.title} 대표 이미지`} />
                  {String(post.imageDescription || '').trim() ? (
                    <figcaption className="daily-qt-image-description">{post.imageDescription}</figcaption>
                  ) : null}
                </figure>
              ) : null}
              {post.scriptureText ? <blockquote className="daily-qt-scripture-text">{post.scriptureText}</blockquote> : null}
              <div
                className="daily-qt-detail__content"
                dangerouslySetInnerHTML={{ __html: html }}
              />
              <nav className="daily-qt-detail__nav" aria-label="이전 다음 게시글">
                {adjacent.prev ? (
                  <Link to={dailyQtDetailPath(adjacent.prev.id)} className="daily-qt-secondary-button">
                    이전 글 · {adjacent.prev.title}
                  </Link>
                ) : null}
                {adjacent.next ? (
                  <Link to={dailyQtDetailPath(adjacent.next.id)} className="daily-qt-secondary-button">
                    다음 글 · {adjacent.next.title}
                  </Link>
                ) : null}
              </nav>
              <div className="daily-qt-detail__actions">
                <Link to={listPath} className="daily-qt-secondary-button">목록으로</Link>
                {canWrite ? (
                  <>
                    <Link to={dailyQtEditPath(post.id)} className="daily-qt-primary-button">수정하기</Link>
                    <button type="button" className="daily-qt-danger-button" onClick={() => setDeleteOpen(true)}>
                      삭제하기
                    </button>
                  </>
                ) : null}
              </div>
            </>
          )}
        </article>
      </div>

      <Modal isOpen={deleteOpen} title="삭제 확인" onClose={() => !deleting && setDeleteOpen(false)}>
        <p>삭제하시겠습니까?</p>
        <div className="daily-qt-form__actions">
          <button type="button" className="daily-qt-secondary-button" onClick={() => setDeleteOpen(false)} disabled={deleting}>
            취소
          </button>
          <button type="button" className="daily-qt-danger-button" onClick={handleDelete} disabled={deleting}>
            삭제
          </button>
        </div>
      </Modal>
    </div>
  )
}

export default DailyQtDetailPage

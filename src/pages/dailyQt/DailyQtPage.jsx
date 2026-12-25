import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { FiEdit3, FiArrowRight } from 'react-icons/fi'
import DailyQtCalendar from '@/components/dailyQt/DailyQtCalendar'
import DailyQtHero from '@/components/dailyQt/DailyQtHero'
import DailyQtParticipants from '@/components/dailyQt/DailyQtParticipants'
import {
  DAILY_QT_PAGE_SIZE,
  DAILY_QT_WRITE_PATH,
  dailyQtDetailPath,
  dailyQtEditPath,
} from '@/data/dailyQt'
import { useDailyQtAccess } from '@/hooks/useDailyQtAccess'
import {
  fetchDailyQtDrafts,
  fetchDailyQtFeaturedPost,
  fetchDailyQtMonthPosts,
  fetchDailyQtPosts,
  resolveDailyQtThumbnail,
} from '@/services/dailyQt/posts'
import { fetchTodayDailyQtParticipants } from '@/services/dailyQt/participants'
import { getKoreaDateString } from '@/utils/koreaDateTime'
import { getDailyMeditationExcerpt } from '@/utils/dailyQtHtml'
import qtDefaultImage from '@/assets/images/qt/main.png'
import { AUTOCOMPLETE_OFF } from '@/constants/autocomplete'
import './DailyQt.css'

function formatQtDate(value) {
  if (!value) {
    return ''
  }

  const [year, month, day] = String(value).split('-')
  if (!year || !month || !day) {
    return value
  }

  return `${year}.${month}.${day}`
}

function DailyQtPage() {
  const navigate = useNavigate()
  const { canWrite } = useDailyQtAccess()
  const [searchParams, setSearchParams] = useSearchParams()
  const today = getKoreaDateString()
  const page = Math.max(1, Number(searchParams.get('page') || 1))
  const query = searchParams.get('q') || ''
  const searchField = searchParams.get('field') || 'title'
  const selectedDate = searchParams.get('date') || ''
  const [draftQuery, setDraftQuery] = useState(query)
  const [draftField, setDraftField] = useState(searchField)
  const [featured, setFeatured] = useState(null)
  const [featuredImage, setFeaturedImage] = useState(null)
  const [featuredIsToday, setFeaturedIsToday] = useState(false)
  const [posts, setPosts] = useState([])
  const [total, setTotal] = useState(0)
  const [drafts, setDrafts] = useState([])
  const [participants, setParticipants] = useState([])
  const [participantCount, setParticipantCount] = useState(0)
  const [participantsLoading, setParticipantsLoading] = useState(true)
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [calendarYear, setCalendarYear] = useState(() => Number(today.slice(0, 4)))
  const [calendarMonth, setCalendarMonth] = useState(() => Number(today.slice(5, 7)))
  const [monthPosts, setMonthPosts] = useState([])
  const [dateNotice, setDateNotice] = useState('')

  useEffect(() => {
    document.title = '매일 묵상 | 하늘사랑교회'
    return () => {
      document.title = '하늘사랑교회'
    }
  }, [])

  useEffect(() => {
    setDraftQuery(query)
    setDraftField(searchField)
  }, [query, searchField])

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      const [featuredResult, listResult, draftResult] = await Promise.all([
        fetchDailyQtFeaturedPost(),
        fetchDailyQtPosts({
          page,
          pageSize: DAILY_QT_PAGE_SIZE,
          query,
          searchField,
          date: selectedDate,
        }),
        fetchDailyQtDrafts(),
      ])

      if (cancelled) {
        return
      }

      if (!listResult.success) {
        setMessage(listResult.message)
      } else {
        setMessage('')
      }

      setFeatured(featuredResult.post)
      setFeaturedIsToday(Boolean(featuredResult.isToday))
      setPosts(listResult.posts ?? [])
      setTotal(listResult.total ?? 0)
      setDrafts(draftResult.posts ?? [])
      setLoading(false)

      if (featuredResult.post) {
        const image = await resolveDailyQtThumbnail(featuredResult.post)
        if (!cancelled) {
          setFeaturedImage(image || qtDefaultImage)
        }
      } else {
        setFeaturedImage(null)
      }
    }

    load()

    return () => {
      cancelled = true
    }
  }, [page, query, searchField, selectedDate])

  useEffect(() => {
    let cancelled = false

    async function loadParticipants() {
      setParticipantsLoading(true)
      const result = await fetchTodayDailyQtParticipants()
      if (!cancelled) {
        setParticipants(result.participants ?? [])
        setParticipantCount(result.count ?? 0)
        setParticipantsLoading(false)
      }
    }

    loadParticipants()

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    async function loadMonth() {
      const result = await fetchDailyQtMonthPosts(calendarYear, calendarMonth)
      if (!cancelled) {
        setMonthPosts(result.posts ?? [])
      }
    }

    loadMonth()

    return () => {
      cancelled = true
    }
  }, [calendarMonth, calendarYear])

  const markedDates = useMemo(
    () => new Set(monthPosts.map((post) => post.qtDate)),
    [monthPosts],
  )

  const totalPages = Math.max(1, Math.ceil(total / DAILY_QT_PAGE_SIZE))
  const listQuery = searchParams.toString()
  const detailTo = (postId) => {
    const path = dailyQtDetailPath(postId)
    return listQuery ? `${path}?from=${encodeURIComponent(listQuery)}` : path
  }

  const updateParams = (next) => {
    const params = new URLSearchParams()
    const nextPage = next.page ?? page
    const nextQuery = next.query ?? query
    const nextField = next.searchField ?? searchField
    const nextDate = next.date ?? selectedDate

    if (nextPage > 1) params.set('page', String(nextPage))
    if (nextQuery) params.set('q', nextQuery)
    if (nextField && nextField !== 'title') params.set('field', nextField)
    if (nextDate) params.set('date', nextDate)
    setSearchParams(params)
  }

  const handleSearch = (event) => {
    event.preventDefault()
    updateParams({ page: 1, query: draftQuery.trim(), searchField: draftField })
  }

  const handleReset = () => {
    setDraftQuery('')
    setDraftField('title')
    setDateNotice('')
    setSearchParams({})
  }

  const handleSelectDate = (dateKey) => {
    const matches = monthPosts.filter((post) => post.qtDate === dateKey)

    if (matches.length === 0) {
      setDateNotice('해당 날짜에 등록된 묵상 글이 없습니다.')
      updateParams({ page: 1, date: dateKey })
      return
    }

    setDateNotice('')

    if (matches.length === 1) {
      navigate(detailTo(matches[0].id))
      return
    }

    updateParams({ page: 1, date: dateKey })
  }

  const changeMonth = (offset) => {
    const next = new Date(calendarYear, calendarMonth - 1 + offset, 1)
    setCalendarYear(next.getFullYear())
    setCalendarMonth(next.getMonth() + 1)
  }

  return (
    <div className="daily-qt-page">
      <DailyQtHero />
      <div className="daily-qt-shell">
        <div className={`daily-qt-layout${canWrite ? '' : ' daily-qt-layout--reader'}`}>
          {canWrite ? (
            <div className="daily-qt-write-slot">
              <Link to={DAILY_QT_WRITE_PATH} className="daily-qt-write-button">
                <FiEdit3 aria-hidden="true" />
                매일 묵상 작성하기
              </Link>
            </div>
          ) : null}

          <div className="daily-qt-main">
            <section className="daily-qt-card" aria-labelledby="daily-qt-featured-title">
              <h2 id="daily-qt-featured-title" className="daily-qt-section-title">최근 게시글</h2>
              {loading ? (
                <p className="daily-qt-empty">게시글을 불러오는 중입니다.</p>
              ) : featured ? (
                <article className="daily-qt-featured">
                  <Link to={detailTo(featured.id)} className="daily-qt-featured__image-link">
                    <img
                      className="daily-qt-featured__image"
                      src={featuredImage || qtDefaultImage}
                      alt="매일 묵상"
                    />
                  </Link>
                  <div className="daily-qt-featured__body">
                    <div className="daily-qt-featured__heading">
                      <h3 className="daily-qt-featured__title">
                        <Link to={detailTo(featured.id)}>{featured.title}</Link>
                      </h3>
                      <p className="daily-qt-featured__author">{featured.authorName}</p>
                    </div>
                    <p className="daily-qt-featured__excerpt">
                      {getDailyMeditationExcerpt(featured) || '본문 미리보기가 없습니다.'}
                    </p>
                    <div className="daily-qt-featured__footer">
                      <time className="daily-qt-featured__date" dateTime={featured.qtDate}>
                        {formatQtDate(featured.qtDate)}
                      </time>
                      <Link to={detailTo(featured.id)} className="daily-qt-primary-button">
                        {featuredIsToday ? '오늘의 묵상 읽기' : '최근 묵상 읽기'}
                        <FiArrowRight aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </article>
              ) : (
                <p className="daily-qt-empty">아직 등록된 묵상 글이 없습니다.</p>
              )}
            </section>

            {canWrite ? (
              <section className="daily-qt-card" aria-labelledby="daily-qt-drafts-title">
                <h2 id="daily-qt-drafts-title" className="daily-qt-section-title">임시저장 · 예약 게시글</h2>
                {drafts.length === 0 ? (
                  <p className="daily-qt-empty">이어 쓸 임시저장 글이 없습니다.</p>
                ) : (
                  <div className="daily-qt-drafts">
                    {drafts.map((post) => (
                      <Link key={post.id} to={dailyQtEditPath(post.id)}>
                        {post.status === 'scheduled' ? '예약' : '임시저장'} · {post.title} · {formatQtDate(post.qtDate)}
                      </Link>
                    ))}
                  </div>
                )}
              </section>
            ) : null}

            <section className="daily-qt-card" aria-labelledby="daily-qt-list-title">
              <h2 id="daily-qt-list-title" className="daily-qt-section-title">매일 묵상 목록</h2>
              <form className="daily-qt-search" onSubmit={handleSearch} autoComplete="off">
                <label className="visually-hidden" htmlFor="daily-qt-search-field">검색 범위</label>
                <select
                  id="daily-qt-search-field"
                  value={draftField}
                  onChange={(event) => setDraftField(event.target.value)}
                >
                  <option value="title">제목</option>
                  <option value="content">본문</option>
                  <option value="all">제목+본문</option>
                </select>
                <label className="visually-hidden" htmlFor="daily-qt-search">검색어</label>
                <input
                  id="daily-qt-search"
                  type="search"
                  value={draftQuery}
                  onChange={(event) => setDraftQuery(event.target.value)}
                  placeholder="검색어를 입력하세요"
                  autoComplete={AUTOCOMPLETE_OFF}
                />
                <button type="submit">검색</button>
                <button type="button" className="daily-qt-secondary-button" onClick={handleReset}>
                  검색 초기화
                </button>
              </form>

              {dateNotice && posts.length > 0 ? <p className="daily-qt-notice">{dateNotice}</p> : null}
              {message ? <p className="daily-qt-notice">{message}</p> : null}

              {loading ? (
                <p className="daily-qt-empty">목록을 불러오는 중입니다.</p>
              ) : posts.length === 0 ? (
                <p className="daily-qt-empty">
                  {selectedDate ? '해당 날짜에 등록된 묵상 글이 없습니다.' : '등록된 묵상 글이 없습니다.'}
                </p>
              ) : (
                <>
                  <table className="daily-qt-table">
                    <thead>
                      <tr>
                        <th>번호</th>
                        <th>게시글 제목</th>
                        <th>작성자</th>
                        <th>작성일</th>
                        <th>조회수</th>
                      </tr>
                    </thead>
                    <tbody>
                      {posts.map((post, index) => (
                        <tr key={post.id}>
                          <td>{total - (page - 1) * DAILY_QT_PAGE_SIZE - index}</td>
                          <td>
                            <Link to={detailTo(post.id)}>{post.title}</Link>
                          </td>
                          <td>{post.authorName}</td>
                          <td>{formatQtDate(post.qtDate)}</td>
                          <td>{post.viewCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <ul className="daily-qt-mobile-list">
                    {posts.map((post) => (
                      <li key={post.id}>
                        <Link to={detailTo(post.id)}>
                          <strong>{post.title}</strong>
                          <span className="daily-qt-list__meta">
                            {post.authorName} · {formatQtDate(post.qtDate)} · 조회 {post.viewCount}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  {totalPages > 1 ? (
                    <nav className="daily-qt-pagination" aria-label="게시판 페이지">
                      <button
                        type="button"
                        className="daily-qt-page-button"
                        onClick={() => updateParams({ page: Math.max(1, page - 1) })}
                        disabled={page <= 1}
                        aria-label="이전 페이지"
                      >
                        ‹
                      </button>
                      {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => (
                        <button
                          key={pageNumber}
                          type="button"
                          className={`daily-qt-page-button${pageNumber === page ? ' is-active' : ''}`}
                          onClick={() => updateParams({ page: pageNumber })}
                          aria-current={pageNumber === page ? 'page' : undefined}
                        >
                          {pageNumber}
                        </button>
                      ))}
                      <button
                        type="button"
                        className="daily-qt-page-button"
                        onClick={() => updateParams({ page: Math.min(totalPages, page + 1) })}
                        disabled={page >= totalPages}
                        aria-label="다음 페이지"
                      >
                        ›
                      </button>
                    </nav>
                  ) : null}
                </>
              )}
            </section>
          </div>

          <div className="daily-qt-calendar-slot">
            <DailyQtCalendar
              year={calendarYear}
              month={calendarMonth}
              today={today}
              selectedDate={selectedDate}
              markedDates={markedDates}
              onPrev={() => changeMonth(-1)}
              onNext={() => changeMonth(1)}
              onToday={() => {
                setCalendarYear(Number(today.slice(0, 4)))
                setCalendarMonth(Number(today.slice(5, 7)))
                setDateNotice('')
              }}
              onSelect={handleSelectDate}
            />
          </div>

          <div className="daily-qt-participants-slot">
            <DailyQtParticipants
              participants={participants}
              count={participantCount}
              loading={participantsLoading}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

export default DailyQtPage

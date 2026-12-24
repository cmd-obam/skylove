import { useEffect, useState } from 'react'
import { GIFT_THIEF_TITLE, giftThiefPromoPhase } from '@/data/giftThiefPromo'
import {
  GIFT_THIEF_RANKING_CLOSED_MESSAGE,
  GIFT_THIEF_TEST_RANKING_MESSAGE,
} from '@/services/giftThief/ranking.js'
import { fetchGiftThiefRanking } from '@/services/giftThief/ranking.js'
import {
  formatGiftThiefCount,
  giftThiefDeveloperMessage,
  giftThiefScore,
} from './score.js'
import runUrl from './run.png'
import './GiftThiefRanking.css'

const SANTA_SHEET = { w: 2172, h: 724 }
const SANTA_STAND = { x: 17, y: 193, w: 349, h: 355 }

function SantaStand({ height }) {
  const scale = height / SANTA_STAND.h
  return (
    <span
      className="gt-rank__santa"
      style={{ width: SANTA_STAND.w * scale, height }}
      aria-hidden="true"
    >
      <img
        src={runUrl}
        alt=""
        draggable="false"
        style={{
          width: SANTA_SHEET.w * scale,
          height: SANTA_SHEET.h * scale,
          transform: `translate(${-SANTA_STAND.x * scale}px, ${-SANTA_STAND.y * scale}px)`,
        }}
      />
    </span>
  )
}

function DeveloperPanel({ developer, developerStatus, myBestTotal }) {
  const hasRecord = developerStatus === 'ready' && developer
  const message = developerStatus === 'error'
    ? '개발자 기록을 불러오지 못했습니다.'
    : giftThiefDeveloperMessage(hasRecord ? developer.total : null, myBestTotal)
  const tone = !hasRecord
    ? ''
    : myBestTotal != null && myBestTotal > developer.total
      ? ' is-ahead'
      : myBestTotal != null && myBestTotal === developer.total
        ? ' is-tie'
        : ''

  return (
    <aside className="gt-rank__dev" aria-label="개발자 최고 기록">
      <h3 className="gt-rank__dev-title">개발자는 몇점일까?</h3>
      <SantaStand height={108} />
      <p className="gt-rank__dev-score">
        {hasRecord ? `${formatGiftThiefCount(developer.total)}점` : '--점'}
      </p>
      {hasRecord ? (
        <>
          <p className="gt-rank__dev-meta">거리 {formatGiftThiefCount(developer.distance)}m</p>
          <p className="gt-rank__dev-meta">동전 {formatGiftThiefCount(developer.coins)}</p>
        </>
      ) : null}
      <p className={`gt-rank__dev-note${tone}`}>{message}</p>
    </aside>
  )
}

function GiftThiefRanking({
  highlightRunId = null,
  onClose,
  onRestart = null,
  onExit = null,
  distance = null,
  coins = null,
  gifts = 0,
  record = null,
  page = false,
}) {
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState('loading')
  const [rows, setRows] = useState([])
  const [developer, setDeveloper] = useState(null)
  const [developerStatus, setDeveloperStatus] = useState('loading')
  const [currentUserId, setCurrentUserId] = useState(null)

  useEffect(() => {
    let active = true
    setStatus('loading')
    setDeveloperStatus('loading')
    fetchGiftThiefRanking().then((result) => {
      if (!active) return
      if (!result.success) {
        setRows([])
        setDeveloper(null)
        setDeveloperStatus('error')
        setCurrentUserId(null)
        setStatus('error')
        return
      }
      setRows(result.rows)
      setDeveloper(result.developer)
      setDeveloperStatus(result.developerStatus)
      setCurrentUserId(result.currentUserId ?? null)
      setStatus(result.rows.length ? 'ready' : 'empty')
    })
    return () => {
      active = false
    }
  }, [attempt])

  const showRun = distance != null && coins != null
  const score = showRun ? giftThiefScore(distance, coins, gifts) : null
  const total = record?.success ? record.total : score?.total
  let rankLabel = '확인 중'
  if (record?.code === 'preview') rankLabel = '테스트'
  else if (record?.code === 'closed') rankLabel = '종료'
  else if (record && !record.success) rankLabel = '미기록'
  else if (record?.success) rankLabel = record.rank == null ? '기록됨' : `${record.rank}위`
  const rankingPreview = giftThiefPromoPhase() === 'preview'
  const myBestTotal = currentUserId
    ? rows.find((row) => row.userId === currentUserId)?.total ?? null
    : null
  const boardReady = status === 'ready' || status === 'empty'

  return (
    <section className={page ? 'gt-rank gt-rank--page' : 'gt-rank'} aria-label={`${GIFT_THIEF_TITLE} 랭킹`}>
      {page && !onClose ? null : (
        <header className="gt-rank__header">
          <h2 className="gt-rank__title">{GIFT_THIEF_TITLE} 랭킹</h2>
          {onClose ? (
            <button type="button" className="gt-rank__close" aria-label="닫기" onClick={onClose}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          ) : null}
        </header>
      )}
      {showRun && score ? (
        <p className="gt-rank__summary">
          <span>순위 {rankLabel}</span>
          <span>총점 {total ?? '-'}</span>
          <span>거리 {score.distance}m</span>
          <span>동전 {score.coins}</span>
          <span>선물 {score.gifts}개 {score.giftPoints}점</span>
        </p>
      ) : null}
      {record?.code === 'preview' || record?.code === 'closed' || rankingPreview ? (
        <p className="gt-rank__note">
          {record?.message || (rankingPreview ? GIFT_THIEF_TEST_RANKING_MESSAGE : GIFT_THIEF_RANKING_CLOSED_MESSAGE)}
        </p>
      ) : null}
      <div className="gt-rank__body">
        {status === 'loading' ? <p className="gt-rank__state">랭킹을 불러오는 중입니다.</p> : null}
        {status === 'error' ? (
          <div className="gt-rank__state">
            <p>랭킹을 불러오지 못했습니다.</p>
            <button type="button" className="gt-rank__retry" onClick={() => setAttempt((value) => value + 1)}>
              다시 불러오기
            </button>
          </div>
        ) : null}
        {boardReady ? (
          <div className="gt-rank__split">
            <div className="gt-rank__board">
              {status === 'empty' ? <p className="gt-rank__state">아직 랭킹이 없습니다.</p> : null}
              {status === 'ready' ? (
                <>
                  <div className="gt-rank__columns" aria-hidden="true">
                    <span>순위</span>
                    <span>이름</span>
                    <span>거리</span>
                    <span>동전</span>
                    <span>총점</span>
                  </div>
                  <ol className="gt-rank__list">
                    {rows.map((row) => (
                      <li
                        key={row.runId}
                        className={`gt-rank__row${row.rank <= 3 ? ` is-${row.rank}` : ''}${row.runId === highlightRunId || (currentUserId && row.userId === currentUserId) ? ' is-mine' : ''}`}
                      >
                        <span className="gt-rank__place">{row.rank}위</span>
                        <strong className="gt-rank__name">{row.name}</strong>
                        <span className="gt-rank__meta">{row.distance}m</span>
                        <span className="gt-rank__meta">{row.coins}</span>
                        <span className="gt-rank__total">{row.total}</span>
                      </li>
                    ))}
                  </ol>
                </>
              ) : null}
            </div>
            <DeveloperPanel
              developer={developer}
              developerStatus={developerStatus}
              myBestTotal={myBestTotal}
            />
          </div>
        ) : null}
      </div>
      {onRestart || onExit ? (
        <div className="gt-rank__actions">
          {onRestart ? (
            <button type="button" className="gt-rank__restart" onClick={onRestart}>
              재시작
            </button>
          ) : null}
          {onExit ? (
            <button type="button" className="gt-rank__home" onClick={onExit}>
              홈으로 이동
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

export default GiftThiefRanking

import { FiUser } from 'react-icons/fi'
import { DAILY_QT_PARTICIPANT_PREVIEW } from '@/data/dailyQt'

function formatParticipationTime(value) {
  if (!value) {
    return ''
  }

  return new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value))
}

function DailyQtParticipants({ participants = [], count = 0, loading = false }) {
  return (
    <section className="daily-qt-card daily-qt-participants" aria-labelledby="daily-qt-participants-title">
      <div className="daily-qt-participants__header">
        <h2 id="daily-qt-participants-title">오늘의 참여자</h2>
        <span>{count}명</span>
      </div>
      {loading ? (
        <p className="daily-qt-empty">참여자를 불러오는 중입니다.</p>
      ) : participants.length === 0 ? (
        <p className="daily-qt-empty">아직 오늘의 참여자가 없습니다.</p>
      ) : (
        <ul className={`daily-qt-participants__list${participants.length > DAILY_QT_PARTICIPANT_PREVIEW ? ' is-scroll' : ''}`}>
          {participants.map((person, index) => (
            <li key={`${person.displayName}-${person.participatedAt}-${index}`}>
              <span className="daily-qt-participants__avatar" aria-hidden="true">
                <FiUser />
              </span>
              <span className="daily-qt-participants__meta">
                <strong>{person.nameVisible ? person.displayName : '비공개'}</strong>
                <span>
                  {person.roleLabel || '회원'}
                  {person.participatedAt ? ` · ${formatParticipationTime(person.participatedAt)}` : ''}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default DailyQtParticipants

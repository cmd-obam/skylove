import { useMemo } from 'react'
import { FiChevronLeft, FiChevronRight } from 'react-icons/fi'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

function pad(value) {
  return String(value).padStart(2, '0')
}

function toDateKey(year, month, day) {
  return `${year}-${pad(month)}-${pad(day)}`
}

function DailyQtCalendar({
  year,
  month,
  today,
  selectedDate,
  markedDates,
  onPrev,
  onNext,
  onToday,
  onSelect,
}) {
  const cells = useMemo(() => {
    const firstWeekday = new Date(year, month - 1, 1).getDay()
    const lastDate = new Date(year, month, 0).getDate()
    const items = []

    for (let index = 0; index < firstWeekday; index += 1) {
      items.push(null)
    }

    for (let day = 1; day <= lastDate; day += 1) {
      items.push(day)
    }

    return items
  }, [month, year])

  return (
    <section className="daily-qt-card daily-qt-calendar" aria-labelledby="daily-qt-calendar-title">
      <div className="daily-qt-calendar__header">
        <button type="button" className="daily-qt-icon-button" onClick={onPrev} aria-label="이전 월">
          <FiChevronLeft aria-hidden="true" />
        </button>
        <h2 id="daily-qt-calendar-title" className="daily-qt-calendar__title">
          {year}년 {month}월
        </h2>
        <button type="button" className="daily-qt-icon-button" onClick={onNext} aria-label="다음 월">
          <FiChevronRight aria-hidden="true" />
        </button>
      </div>
      <button type="button" className="daily-qt-calendar__today" onClick={onToday}>
        오늘
      </button>
      <div className="daily-qt-calendar__weekdays">
        {WEEKDAYS.map((label, index) => (
          <span
            key={label}
            className={`daily-qt-calendar__weekday${
              index === 0 ? ' is-sunday' : ''
            }${index === 6 ? ' is-saturday' : ''}`}
          >
            {label}
          </span>
        ))}
      </div>
      <div className="daily-qt-calendar__grid">
        {cells.map((day, index) => {
          if (!day) {
            return <span key={`empty-${index}`} className="daily-qt-calendar__empty" />
          }

          const dateKey = toDateKey(year, month, day)
          const weekday = new Date(year, month - 1, day).getDay()
          const isToday = dateKey === today
          const isSelected = dateKey === selectedDate
          const hasPost = markedDates.has(dateKey)

          return (
            <button
              key={dateKey}
              type="button"
              className={`daily-qt-calendar__day${isToday ? ' is-today' : ''}${
                isSelected ? ' is-selected' : ''
              }${weekday === 0 ? ' is-sunday' : ''}${weekday === 6 ? ' is-saturday' : ''}`}
              onClick={() => onSelect(dateKey)}
            >
              <span>{day}</span>
              {hasPost ? <span className="daily-qt-calendar__dot" aria-hidden="true" /> : null}
            </button>
          )
        })}
      </div>
    </section>
  )
}

export default DailyQtCalendar

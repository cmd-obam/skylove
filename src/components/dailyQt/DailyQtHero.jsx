import qtMainImage from '@/assets/images/qt/main.png'

function DailyQtHero() {
  return (
    <header className="daily-qt-hero">
      <img
        className="daily-qt-hero__image"
        src={qtMainImage}
        alt=""
        aria-hidden="true"
      />
      <div className="daily-qt-hero__shade" aria-hidden="true" />
      <div className="daily-qt-hero__inner">
        <p className="daily-qt-hero__eyebrow">DAILY MEDITATION</p>
        <h1 className="daily-qt-hero__title">매일 묵상</h1>
        <p className="daily-qt-hero__subtitle">하나님의 말씀으로 오늘을 시작합니다.</p>
      </div>
    </header>
  )
}

export default DailyQtHero

import { useEffect, useRef, useState } from 'react'
import { CAUTION_SLIP } from './config.js'
import { FOOTREST_LAYOUT } from './platforms.js'
import jumpUrl from './jump.png'
import jump2Url from './jump2.png'
import slideUrl from './Sliding.png'
import runUrl from './run.png'
import canUrl from './can.png'
import petUrl from './pet.png'
import clothingUrl from './Clothing.png'
import cautionUrl from './Caution Slip.png'
import footrestUrl from './Footrest.png'
import footrest2Url from './Footrest2.png'
import upPadUrl from './up.png'
import downPadUrl from './down.png'
import './GiftThiefGuide.css'

const SHEET = { w: 2172, h: 724 }

/** Same frames the runner draws: jump apex, tumble, and the low slide hold. */
const JUMP_APEX = { x: 1090, y: 124, w: 334, h: 459 }
const JUMP2_TUMBLE = { x: 1101, y: 218, w: 245, h: 254 }
const SLIDE_HOLD = { x: 1080, y: 183, w: 374, h: 342 }
const RUN_STAND = { x: 17, y: 193, w: 349, h: 355 }

const BINS = [
  { src: canUrl, sheet: { w: 1312, h: 1199 }, crop: { x: 226, y: 96, w: 862, h: 1011 }, name: '캔 분리수거함' },
  { src: petUrl, sheet: { w: 1312, h: 1199 }, crop: { x: 227, y: 101, w: 865, h: 999 }, name: '페트병 분리수거함' },
  { src: clothingUrl, sheet: { w: 1312, h: 1199 }, crop: { x: 218, y: 84, w: 867, h: 993 }, name: '의류수거함' },
  { src: cautionUrl, sheet: { w: 1536, h: 1024 }, crop: CAUTION_SLIP.crop, name: '주의 표지판' },
]

function SpriteCrop({ src, sheet, crop, alt, height }) {
  const scale = height / crop.h
  return (
    <span className="gt-guide__crop" style={{ width: crop.w * scale, height }}>
      <img
        src={src}
        alt={alt}
        draggable="false"
        style={{
          width: sheet.w * scale,
          height: sheet.h * scale,
          transform: `translate(${-crop.x * scale}px, ${-crop.y * scale}px)`,
        }}
      />
    </span>
  )
}

function ControlChip({ kind, label }) {
  return (
    <span className={`gt-guide__chip gt-guide__chip--${kind}`}>
      <span className="gt-guide__mark">
        <img src={kind === 'jump' ? upPadUrl : downPadUrl} alt="" draggable="false" />
      </span>
      <span>{label}</span>
    </span>
  )
}

function HeartRow({ filled }) {
  return (
    <span className="gt-guide__hearts" aria-hidden="true">
      {Array.from({ length: 5 }, (_, index) => (
        <span key={index} className={index < filled ? 'is-full' : 'is-empty'}>
          ♥
        </span>
      ))}
    </span>
  )
}

function GiftThiefGuide({ onStart, onBack }) {
  const [step, setStep] = useState(0)
  const rootRef = useRef(null)
  const last = step === 2

  useEffect(() => {
    rootRef.current?.scrollIntoView({ block: 'start' })
  }, [step])

  return (
    <section className="gt-guide" aria-label="게임 방법 안내" ref={rootRef}>
      {step === 0 ? (
        <header className="gt-guide__header">
          <h2 className="gt-guide__title">게임 방법 안내</h2>
          <p className="gt-guide__lead">
            산타크로스가 되어 선물을 배달하러 출발해 볼까요? 장애물을 피하고 발판을 활용해 더 멀리 달려보세요!
          </p>
        </header>
      ) : null}

      {step === 0 ? (
      <section className="gt-guide__section" aria-labelledby="gt-guide-controls">
        <h3 id="gt-guide-controls">작동 방법</h3>
        <div className="gt-guide__cards">
          <article className="gt-guide__card">
            <h4>점프</h4>
            <div className="gt-guide__visual">
              <ControlChip kind="jump" label="점프" />
              <SpriteCrop src={jumpUrl} sheet={SHEET} crop={JUMP_APEX} alt="점프하는 산타" height={108} />
            </div>
            <p>위 버튼을 한 번 누르면 점프합니다. 장애물을 뛰어넘어 피해 보세요!</p>
          </article>

          <article className="gt-guide__card">
            <h4>2단 점프</h4>
            <div className="gt-guide__visual">
              <span className="gt-guide__presses" aria-hidden="true">
                <ControlChip kind="jump" label="점프" />
                <ControlChip kind="jump" label="점프" />
              </span>
              <span className="gt-guide__compare">
                <SpriteCrop src={jumpUrl} sheet={SHEET} crop={JUMP_APEX} alt="한 번 점프한 산타" height={92} />
                <SpriteCrop src={jump2Url} sheet={SHEET} crop={JUMP2_TUMBLE} alt="공중에서 한 바퀴 구르는 산타" height={92} />
              </span>
            </div>
            <p>공중에 떠 있는 상태에서 위 버튼을 한 번 더 누르면 2단 점프를 할 수 있어요!</p>
          </article>

          <article className="gt-guide__card">
            <h4>슬라이딩</h4>
            <div className="gt-guide__visual">
              <ControlChip kind="slide" label="슬라이딩" />
              <SpriteCrop src={slideUrl} sheet={SHEET} crop={SLIDE_HOLD} alt="낮게 기는 산타" height={96} />
            </div>
            <p>아래 버튼을 누르고 있으면 슬라이딩합니다. 낮은 장애물 아래를 통과해 보세요!</p>
          </article>
        </div>
      </section>
      ) : null}

      {step === 1 ? (
      <section className="gt-guide__section" aria-labelledby="gt-guide-hit">
        <h3 id="gt-guide-hit">장애물에 부딪히면 하트가 줄어요!</h3>
        <div className="gt-guide__heart-line" aria-label="하트 5개에서 하나씩 줄어듭니다">
          <HeartRow filled={5} />
          <span className="gt-guide__heart-arrow" aria-hidden="true">→</span>
          <HeartRow filled={4} />
          <span className="gt-guide__heart-arrow" aria-hidden="true">→</span>
          <HeartRow filled={3} />
          <span className="gt-guide__heart-arrow" aria-hidden="true">→</span>
          <HeartRow filled={2} />
          <span className="gt-guide__heart-arrow" aria-hidden="true">→</span>
          <HeartRow filled={1} />
        </div>
        <ul className="gt-guide__obstacles">
          {BINS.map((item) => (
            <li key={item.name}>
              <SpriteCrop src={item.src} sheet={item.sheet} crop={item.crop} alt="" height={84} />
              <span>{item.name}</span>
            </li>
          ))}
        </ul>
        <p>장애물에 부딪히면 하트가 하나씩 줄어들어요. 하트는 5개이고, 모두 사라지기 전에 장애물을 피해 보세요!</p>
        <p>선물 상자 1개는 5점입니다.</p>
      </section>
      ) : null}

      {step === 2 ? (
      <section className="gt-guide__section" aria-labelledby="gt-guide-platform">
        <h3 id="gt-guide-platform">발판을 활용해 보세요!</h3>
        <div className="gt-guide__platforms">
          <figure>
            <div className="gt-guide__stand">
              <SpriteCrop src={runUrl} sheet={SHEET} crop={RUN_STAND} alt="" height={78} />
              <SpriteCrop
                src={footrestUrl}
                sheet={{ w: 1774, h: 887 }}
                crop={FOOTREST_LAYOUT.footrest.crop}
                alt="눈 쌓인 발판"
                height={58}
              />
            </div>
            <figcaption>발판</figcaption>
          </figure>
          <figure>
            <SpriteCrop
              src={footrest2Url}
              sheet={{ w: 1774, h: 887 }}
              crop={FOOTREST_LAYOUT.footrest2.crop}
              alt="두 번째 발판"
              height={58}
            />
            <figcaption>발판 2</figcaption>
          </figure>
        </div>
        <p>발판은 밟고 올라설 수 있어요! 발판 위에서도 점프와 2단 점프를 활용해 다음 장애물을 피해 보세요.</p>
      </section>
      ) : null}

      <div className="gt-guide__actions">
        {last ? (
          <button type="button" className="gt-guide__start" onClick={onStart}>
            시작하기
          </button>
        ) : (
          <button type="button" className="gt-guide__start" onClick={() => setStep((current) => current + 1)}>
            다음
          </button>
        )}
        <button type="button" className="gt-guide__back" onClick={onBack}>
          뒤로 가기
        </button>
      </div>
    </section>
  )
}

export default GiftThiefGuide

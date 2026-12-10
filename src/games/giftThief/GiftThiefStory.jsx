import { useEffect, useRef } from 'react'
import post1Url from './post1.png'
import { GIFT_THIEF_TITLE, STORY_HOLD_MS } from '@/data/giftThiefPromo'
import './GiftThiefStory.css'

function GiftThiefStory({ onDone }) {
  const timerRef = useRef(0)
  const startedRef = useRef(false)

  useEffect(() => () => window.clearTimeout(timerRef.current), [])

  const begin = () => {
    if (startedRef.current) {
      return
    }
    startedRef.current = true
    timerRef.current = window.setTimeout(onDone, STORY_HOLD_MS)
  }

  const skip = () => {
    window.clearTimeout(timerRef.current)
    onDone()
  }

  return (
    <div className="gt-story">
      <img
        src={post1Url}
        alt={GIFT_THIEF_TITLE}
        draggable="false"
        onLoad={begin}
        onError={begin}
        ref={(node) => {
          if (node?.complete && node.naturalWidth > 0) {
            begin()
          }
        }}
      />
      <button type="button" className="gt-story__skip" onClick={skip}>
        건너뛰기
      </button>
    </div>
  )
}

export default GiftThiefStory

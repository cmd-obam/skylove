import { useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import Modal from '@/components/common/Modal'
import PrayerCopyGuard from '@/components/prayer/PrayerCopyGuard'
import PrayerForm from '@/components/prayer/PrayerForm'
import PrayerHero from '@/components/prayer/PrayerHero'
import { PRAYER_PATH, prayerDetailPath } from '@/data/prayerMenu'
import {
  draftForPrayerBoard,
  EMPTY_PRAYER_DRAFT,
  PRAYER_WRITE_BOARD_KEY,
  resolvePrayerWriteBoard,
  validatePrayerDraft,
} from '@/services/prayer/present'
import { createPrayerRequest } from '@/services/prayer/requests'
import './Prayer.css'

function storedWriteBoard() {
  try {
    return sessionStorage.getItem(PRAYER_WRITE_BOARD_KEY)
  } catch {
    return null
  }
}

function prayerWriteBoard(param, location) {
  return resolvePrayerWriteBoard({
    param,
    search: location.search,
    stateBoard: location.state?.board,
    stored: storedWriteBoard(),
  })
}

function leavePrayerWrite(navigate, board) {
  if (board === 'together' || board === 'answered') {
    navigate(`${PRAYER_PATH}?board=${board}`, { replace: true })
    return
  }

  if (board === 'praying') {
    navigate(PRAYER_PATH, { replace: true })
    return
  }

  navigate(-1)
}

function PrayerWritePage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { board: boardParam } = useParams()
  const board = prayerWriteBoard(boardParam, location)
  const [draft, setDraft] = useState(EMPTY_PRAYER_DRAFT)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [confirmLeave, setConfirmLeave] = useState(false)
  const hasWrittenText = [draft.writerName, draft.otherText, draft.content].some(
    (value) => String(value ?? '').length > 0,
  )

  const handleSubmit = async (event) => {
    event.preventDefault()
    const nextDraft = draftForPrayerBoard(draft, board)
    const validation = validatePrayerDraft(nextDraft)

    if (validation) {
      setError(validation)
      return
    }

    setSubmitting(true)
    setError('')
    const result = await createPrayerRequest(nextDraft)
    setSubmitting(false)

    if (!result.success) {
      setError(result.message)
      return
    }

    navigate(prayerDetailPath(result.id), { replace: true })
  }

  const handleBack = () => {
    if (hasWrittenText) {
      setConfirmLeave(true)
      return
    }

    leavePrayerWrite(navigate, board)
  }

  return (
    <PrayerCopyGuard>
      <div className="prayer-page prayer-page--write">
        <PrayerHero title="기도 제목 작성" />
        <div className="prayer-page__inner">
          <PrayerForm
            draft={draft}
            onChange={setDraft}
            onSubmit={handleSubmit}
            submitting={submitting}
            error={error}
            submitLabel="기도 요청하기"
            onBack={handleBack}
            variant="request"
          />
        </div>
        <Modal isOpen={confirmLeave} title="이전 페이지로 돌아갈까요?" align="center" onClose={() => setConfirmLeave(false)}>
          <p>이전 페이지로 이동하면 작성된 내용은 사라집니다.</p>
          <div className="prayer-inline-actions">
            <button type="button" className="prayer-button" onClick={() => leavePrayerWrite(navigate, board)}>
              확인
            </button>
            <button type="button" className="prayer-button prayer-button--ghost" onClick={() => setConfirmLeave(false)}>
              취소
            </button>
          </div>
        </Modal>
      </div>
    </PrayerCopyGuard>
  )
}

export default PrayerWritePage

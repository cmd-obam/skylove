import { useState } from 'react'
import {
  FiBold,
  FiItalic,
  FiUnderline,
  FiAlignLeft,
  FiAlignCenter,
  FiAlignRight,
  FiAlignJustify,
  FiLink,
  FiImage,
  FiVideo,
  FiList,
  FiMinus,
  FiType,
  FiRotateCcw,
  FiRotateCw,
} from 'react-icons/fi'
import {
  MdFormatListNumbered,
  MdFormatStrikethrough,
  MdChecklist,
  MdFormatIndentIncrease,
  MdFormatIndentDecrease,
  MdFormatClear,
} from 'react-icons/md'
import { BsQuote, BsCodeSlash } from 'react-icons/bs'
import { FaYoutube } from 'react-icons/fa'
import { extractYouTubeVideoId } from '@/utils/youtube'

const FONT_SIZES = [
  { label: '기본', value: '' },
  { label: '12', value: '12px' },
  { label: '14', value: '14px' },
  { label: '16', value: '16px' },
  { label: '18', value: '18px' },
  { label: '24', value: '24px' },
  { label: '32', value: '32px' },
]

const LINE_HEIGHTS = [
  { label: '줄간격', value: '' },
  { label: '1.5', value: '1.5' },
  { label: '1.8', value: '1.8' },
  { label: '2.0', value: '2' },
]

const TEXT_COLORS = ['#1f3a5f', '#111111', '#e11d48', '#2563eb', '#059669', '#d97706', '#ffffff']
const HIGHLIGHT_COLORS = ['#fef08a', '#bbf7d0', '#bfdbfe', '#fecaca', '#e9d5ff', '#ffffff']

function ToolButton({ active, disabled, onClick, title, children }) {
  return (
    <button
      type="button"
      className={`board-editor__tool${active ? ' board-editor__tool--active' : ''}`}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
    >
      {children}
    </button>
  )
}

function ColorMenu({ label, value, colors, onChange }) {
  const [open, setOpen] = useState(false)

  return (
    <div className="board-editor__color-menu">
      <button
        type="button"
        className="board-editor__color-button"
        title={label}
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span>{label === '글자색' ? 'A' : '배경'}</span>
        <span className="board-editor__color-swatch" style={{ background: value }} />
      </button>
      {open ? (
        <div className="board-editor__color-pop" role="listbox" aria-label={label}>
          {colors.map((color) => (
            <button
              key={color}
              type="button"
              className="board-editor__color-choice"
              style={{ background: color }}
              title={`${label} ${color}`}
              aria-label={`${label} ${color}`}
              onClick={() => {
                onChange(color)
                setOpen(false)
              }}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

function BoardEditorToolbar({ editor, onInsertImage, onInsertVideo, uploading, hideMediaTools = false, features = {} }) {
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkUrl, setLinkUrl] = useState('https://')
  const [linkText, setLinkText] = useState('')
  const [youtubeOpen, setYoutubeOpen] = useState(false)
  const [youtubeUrl, setYoutubeUrl] = useState('')
  const [youtubeError, setYoutubeError] = useState('')
  const [moreOpen, setMoreOpen] = useState(false)

  if (!editor) {
    return null
  }

  const currentFontSize = editor.getAttributes('textStyle').fontSize || ''
  const currentColor = editor.getAttributes('textStyle').color || '#1f3a5f'
  const currentHighlight = editor.getAttributes('highlight').color || '#fef08a'
  const currentLineHeight = editor.getAttributes('paragraph').lineHeight
    || editor.getAttributes('heading').lineHeight
    || ''

  const openLinkDialog = () => {
    const previous = editor.getAttributes('link').href || 'https://'
    const { from, to } = editor.state.selection
    const selected = editor.state.doc.textBetween(from, to, ' ')
    setLinkUrl(previous)
    setLinkText(selected)
    setLinkOpen(true)
  }

  const applyLink = () => {
    const href = linkUrl.trim()
    if (!href) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run()
      setLinkOpen(false)
      return
    }

    const { from, to } = editor.state.selection
    if (from === to && !linkText.trim()) {
      window.alert('링크를 넣을 텍스트를 선택하거나 표시 문구를 입력해 주세요.')
      return
    }

    if (from === to && linkText.trim()) {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'text',
          text: linkText.trim(),
          marks: [{ type: 'link', attrs: { href } }],
        })
        .run()
    } else {
      editor.chain().focus().extendMarkRange('link').setLink({ href }).run()
    }

    setLinkOpen(false)
  }

  const applyYoutube = () => {
    const videoId = extractYouTubeVideoId(youtubeUrl)
    if (!videoId) {
      setYoutubeError('올바른 유튜브 주소를 입력해 주세요.')
      return
    }

    editor.chain().focus().insertBoardYoutube(videoId).run()
    setYoutubeOpen(false)
    setYoutubeUrl('')
    setYoutubeError('')
  }

  return (
    <div className="board-editor__toolbar" role="toolbar" aria-label="본문 서식">
      <div className="board-editor__toolbar-group">
        <ToolButton title="실행 취소" disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}>
          <FiRotateCcw />
        </ToolButton>
        <ToolButton title="다시 실행" disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()}>
          <FiRotateCw />
        </ToolButton>
      </div>

      <div className="board-editor__toolbar-group">
        <ToolButton title="굵게" active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}>
          <FiBold />
        </ToolButton>
        <ToolButton title="기울임" active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}>
          <FiItalic />
        </ToolButton>
        <ToolButton title="밑줄" active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()}>
          <FiUnderline />
        </ToolButton>
        <ToolButton title="취소선" active={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()}>
          <MdFormatStrikethrough />
        </ToolButton>
      </div>

      <div className="board-editor__toolbar-group">
        {[1, 2, 3, 4].map((level) => (
          <ToolButton
            key={level}
            title={`제목 ${level}단계`}
            active={editor.isActive('heading', { level })}
            onClick={() => editor.chain().focus().toggleHeading({ level }).run()}
          >
            H{level}
          </ToolButton>
        ))}
        <ToolButton title="본문 문단" active={editor.isActive('paragraph')} onClick={() => editor.chain().focus().setParagraph().run()}>
          P
        </ToolButton>
        <label className="board-editor__select-wrap" title="글자 크기">
          <FiType aria-hidden="true" />
          <select
            className="board-editor__select"
            aria-label="글자 크기"
            title="글자 크기"
            value={currentFontSize}
            onChange={(event) => {
              const value = event.target.value
              if (!value) {
                editor.chain().focus().setMark('textStyle', { fontSize: null }).run()
                return
              }
              editor.chain().focus().setMark('textStyle', { fontSize: value }).run()
            }}
          >
            {FONT_SIZES.map((size) => (
              <option key={size.label} value={size.value}>
                {size.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="board-editor__toolbar-group">
        <ColorMenu
          label="글자색"
          value={currentColor}
          colors={TEXT_COLORS}
          onChange={(color) => editor.chain().focus().setColor(color).run()}
        />
        <ColorMenu
          label="배경색"
          value={currentHighlight}
          colors={HIGHLIGHT_COLORS}
          onChange={(color) => editor.chain().focus().toggleHighlight({ color }).run()}
        />
      </div>

      <div className="board-editor__toolbar-group">
        <ToolButton title="왼쪽 정렬" active={editor.isActive({ textAlign: 'left' })} onClick={() => editor.chain().focus().setTextAlign('left').run()}>
          <FiAlignLeft />
        </ToolButton>
        <ToolButton title="가운데 정렬" active={editor.isActive({ textAlign: 'center' })} onClick={() => editor.chain().focus().setTextAlign('center').run()}>
          <FiAlignCenter />
        </ToolButton>
        <ToolButton title="오른쪽 정렬" active={editor.isActive({ textAlign: 'right' })} onClick={() => editor.chain().focus().setTextAlign('right').run()}>
          <FiAlignRight />
        </ToolButton>
        <ToolButton title="양쪽 정렬" active={editor.isActive({ textAlign: 'justify' })} onClick={() => editor.chain().focus().setTextAlign('justify').run()}>
          <FiAlignJustify />
        </ToolButton>
        <label className="board-editor__select-wrap" title="줄간격">
          <select
            className="board-editor__select"
            aria-label="줄간격"
            title="줄간격"
            value={currentLineHeight}
            onChange={(event) => editor.chain().focus().setLineHeight(event.target.value).run()}
          >
            {LINE_HEIGHTS.map((item) => (
              <option key={item.label} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="board-editor__toolbar-group">
        <ToolButton title="글머리 목록" active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}>
          <FiList />
        </ToolButton>
        <ToolButton title="번호 목록" active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
          <MdFormatListNumbered />
        </ToolButton>
        <ToolButton title="체크리스트" active={editor.isActive('taskList')} onClick={() => editor.chain().focus().toggleTaskList().run()}>
          <MdChecklist />
        </ToolButton>
        <ToolButton title="들여쓰기" onClick={() => editor.chain().focus().indentBlock().run()}>
          <MdFormatIndentIncrease />
        </ToolButton>
        <ToolButton title="내어쓰기" onClick={() => editor.chain().focus().outdentBlock().run()}>
          <MdFormatIndentDecrease />
        </ToolButton>
      </div>

      <div className="board-editor__toolbar-group">
        <ToolButton title="인용문" active={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
          <BsQuote />
        </ToolButton>
        <ToolButton title="구분선" onClick={() => editor.chain().focus().setHorizontalRule().run()}>
          <FiMinus />
        </ToolButton>
      </div>

      <div className="board-editor__toolbar-group">
        <ToolButton title="링크 넣기" active={editor.isActive('link')} onClick={openLinkDialog}>
          <FiLink />
        </ToolButton>
        {hideMediaTools ? null : (
          <>
            {features.enableImage === false ? null : (
              <ToolButton title="사진 추가" disabled={uploading} onClick={onInsertImage}>
                <FiImage />
              </ToolButton>
            )}
            {features.enableYoutube === false ? null : (
              <ToolButton title="유튜브 영상 삽입" onClick={() => { setYoutubeOpen(true); setYoutubeError('') }}>
                <FaYoutube />
              </ToolButton>
            )}
            {features.enableVideo === false ? null : (
              <ToolButton title="동영상 추가" disabled={uploading} onClick={onInsertVideo}>
                <FiVideo />
              </ToolButton>
            )}
          </>
        )}
      </div>

      <div className="board-editor__toolbar-group">
        <ToolButton
          title="서식 지우기"
          onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
        >
          <MdFormatClear />
        </ToolButton>
        <div className="board-editor__more">
          <ToolButton title="더보기" onClick={() => setMoreOpen((current) => !current)}>
            더보기
          </ToolButton>
          {moreOpen ? (
            <div className="board-editor__more-menu">
              <ToolButton
                title="코드 블럭"
                active={editor.isActive('codeBlock')}
                onClick={() => {
                  editor.chain().focus().toggleCodeBlock().run()
                  setMoreOpen(false)
                }}
              >
                <BsCodeSlash />
                코드 블럭
              </ToolButton>
            </div>
          ) : null}
        </div>
      </div>

      {editor.isActive('image') && (
        <div className="board-editor__toolbar-group">
          <ToolButton title="바로 옆 이미지와 가로로 배치" disabled={!editor.can().pairWithAdjacentImage()} onClick={() => editor.chain().focus().pairWithAdjacentImage().run()}>
            가로
          </ToolButton>
          <ToolButton title="가로 배치를 풀고 세로로 배치" disabled={!editor.can().unpairImageRow()} onClick={() => editor.chain().focus().unpairImageRow().run()}>
            세로
          </ToolButton>
          <ToolButton title="이미지 앞으로" disabled={!editor.can().moveImageBlock('up')} onClick={() => editor.chain().focus().moveImageBlock('up').run()}>
            위
          </ToolButton>
          <ToolButton title="이미지 뒤로" disabled={!editor.can().moveImageBlock('down')} onClick={() => editor.chain().focus().moveImageBlock('down').run()}>
            아래
          </ToolButton>
          <ToolButton title="이미지 왼쪽" onClick={() => editor.chain().focus().updateAttributes('image', { 'data-align': 'left' }).run()}>
            좌
          </ToolButton>
          <ToolButton title="이미지 가운데" onClick={() => editor.chain().focus().updateAttributes('image', { 'data-align': 'center' }).run()}>
            중
          </ToolButton>
          <ToolButton title="이미지 오른쪽" onClick={() => editor.chain().focus().updateAttributes('image', { 'data-align': 'right' }).run()}>
            우
          </ToolButton>
          <ToolButton title="이미지 작게" onClick={() => editor.chain().focus().updateAttributes('image', { width: '40%' }).run()}>
            40%
          </ToolButton>
          <ToolButton title="이미지 보통" onClick={() => editor.chain().focus().updateAttributes('image', { width: '70%' }).run()}>
            70%
          </ToolButton>
          <ToolButton title="이미지 크게" onClick={() => editor.chain().focus().updateAttributes('image', { width: '100%' }).run()}>
            100%
          </ToolButton>
          <ToolButton title="이미지 삭제" onClick={() => editor.chain().focus().deleteSelection().run()}>
            삭제
          </ToolButton>
        </div>
      )}

      {linkOpen ? (
        <div className="board-editor__dialog" role="dialog" aria-label="링크 입력">
          <label>
            링크 주소
            <input value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} />
          </label>
          <label>
            표시 문구
            <input value={linkText} onChange={(event) => setLinkText(event.target.value)} placeholder="선택한 글자가 없으면 이 문구가 들어갑니다" />
          </label>
          <div className="board-editor__dialog-actions">
            <button type="button" onClick={applyLink}>넣기</button>
            <button type="button" onClick={() => setLinkOpen(false)}>닫기</button>
          </div>
        </div>
      ) : null}

      {youtubeOpen ? (
        <div className="board-editor__dialog" role="dialog" aria-label="유튜브 주소 입력">
          <label>
            유튜브 주소
            <input
              value={youtubeUrl}
              onChange={(event) => setYoutubeUrl(event.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
            />
          </label>
          {youtubeError ? <p className="board-editor__dialog-error">{youtubeError}</p> : null}
          <div className="board-editor__dialog-actions">
            <button type="button" onClick={applyYoutube}>넣기</button>
            <button type="button" onClick={() => setYoutubeOpen(false)}>닫기</button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default BoardEditorToolbar

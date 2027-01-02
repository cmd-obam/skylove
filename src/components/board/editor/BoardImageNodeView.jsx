import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { NodeViewContent, NodeViewWrapper } from '@tiptap/react'
import { readNodePos } from '@/components/board/editor/boardBlockGaps'

export const BoardThumbnailSelectContext = createContext({
  thumbnailSrc: null,
  onSelectThumbnail: null,
  onReplaceImage: null,
  enableImageResize: true,
  enableImageReorder: true,
})

function stopEditorMouseDown(event) {
  event.preventDefault()
  event.stopPropagation()
}

function BoardImageNodeView({ node, selected, editor, getPos }) {
  const {
    thumbnailSrc,
    onSelectThumbnail,
    onReplaceImage,
    enableImageResize,
    enableImageReorder,
  } = useContext(BoardThumbnailSelectContext)
  const src = node.attrs.src || ''
  const align = node.attrs['data-align'] || 'center'
  const width = node.attrs.width || '100%'
  const isRepresentative = Boolean(src && thumbnailSrc && src === thumbnailSrc)
  const pos = readNodePos(getPos)
  const frameRef = useRef(null)
  const [revision, setRevision] = useState(0)
  void revision
  let inRow = false
  if (pos != null && editor) {
    try {
      inRow = editor.state.doc.resolve(pos).parent.type.name === 'boardImageRow'
    } catch {
      inRow = false
    }
  }

  useEffect(() => {
    if (!editor) {
      return undefined
    }

    const refresh = () => setRevision((value) => value + 1)
    editor.on('transaction', refresh)
    return () => editor.off('transaction', refresh)
  }, [editor])

  const selectImage = () => {
    const currentPos = readNodePos(getPos)
    if (!editor || currentPos == null) {
      return null
    }
    return editor.chain().setNodeSelection(currentPos)
  }

  const canPair = Boolean(selected && editor && editor.can().pairWithAdjacentImage())
  const canMoveUp = Boolean(selected && editor && editor.can().moveImageBlock('up'))
  const canMoveDown = Boolean(selected && editor && editor.can().moveImageBlock('down'))

  const handleToggle = (event) => {
    event.preventDefault()
    event.stopPropagation()

    if (!onSelectThumbnail || !src) {
      return
    }

    onSelectThumbnail(isRepresentative ? null : src)
  }

  const startResize = (event) => {
    if (!enableImageResize || !editor || inRow) {
      return
    }

    event.preventDefault()
    event.stopPropagation()

    const frame = frameRef.current
    const editorBox = editor.view.dom.getBoundingClientRect()
    const startX = event.clientX
    const startWidth = frame?.getBoundingClientRect().width || editorBox.width
    const maxWidth = Math.max(editorBox.width - 24, 80)

    const onMove = (moveEvent) => {
      const nextWidth = Math.min(maxWidth, Math.max(80, startWidth + (moveEvent.clientX - startX)))
      const percent = Math.max(20, Math.min(100, Math.round((nextWidth / maxWidth) * 100)))
      selectImage()?.updateAttributes('image', { width: `${percent}%` }).run()
    }

    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  return (
    <NodeViewWrapper
      as="div"
      className={`board-editor-image${selected ? ' is-selected' : ''}${
        isRepresentative ? ' is-thumbnail' : ''
      }`}
      data-align={align}
      data-width={width}
    >
      <div className="board-editor-image__frame" ref={frameRef}>
        <img
          src={src}
          alt={node.attrs.alt || ''}
          className="board-editor-image__img"
          style={{ width: inRow ? '100%' : width, height: 'auto' }}
          draggable={false}
        />
        {isRepresentative ? (
          <span className="board-editor-image__badge" contentEditable={false}>대표</span>
        ) : null}
        {selected ? (
          <div className="board-editor-image__actions" contentEditable={false}>
            {enableImageReorder ? (
              <button type="button" className="board-editor-image__handle" data-drag-handle title="끌어서 이동">
                이동
              </button>
            ) : null}
            <button
              type="button"
              title="왼쪽 정렬"
              onMouseDown={stopEditorMouseDown}
              onClick={() => selectImage()?.updateAttributes('image', { 'data-align': 'left' }).run()}
            >
              좌
            </button>
            <button
              type="button"
              title="가운데 정렬"
              onMouseDown={stopEditorMouseDown}
              onClick={() => selectImage()?.updateAttributes('image', { 'data-align': 'center' }).run()}
            >
              중
            </button>
            <button
              type="button"
              title="오른쪽 정렬"
              onMouseDown={stopEditorMouseDown}
              onClick={() => selectImage()?.updateAttributes('image', { 'data-align': 'right' }).run()}
            >
              우
            </button>
            <button
              type="button"
              title="바로 옆 이미지와 가로로 배치"
              onMouseDown={stopEditorMouseDown}
              disabled={!canPair || pos == null}
              onClick={() => selectImage()?.pairWithAdjacentImage().run()}
            >
              가로
            </button>
            <button
              type="button"
              title="가로 배치를 풀고 세로로 배치"
              onMouseDown={stopEditorMouseDown}
              disabled={!inRow || pos == null}
              onClick={() => selectImage()?.unpairImageRow().run()}
            >
              세로
            </button>
            <button
              type="button"
              title="이미지 위로 이동"
              onMouseDown={stopEditorMouseDown}
              disabled={!canMoveUp || pos == null}
              onClick={() => selectImage()?.moveImageBlock('up').run()}
            >
              위
            </button>
            <button
              type="button"
              title="이미지 아래로 이동"
              onMouseDown={stopEditorMouseDown}
              disabled={!canMoveDown || pos == null}
              onClick={() => selectImage()?.moveImageBlock('down').run()}
            >
              아래
            </button>
            {onReplaceImage ? (
              <button
                type="button"
                title="이미지 교체"
                onMouseDown={stopEditorMouseDown}
                onClick={() => onReplaceImage(readNodePos(getPos))}
              >
                교체
              </button>
            ) : null}
            {onSelectThumbnail ? (
              <button
                type="button"
                title={isRepresentative ? '대표 이미지 해제' : '대표 이미지로 지정'}
                onMouseDown={stopEditorMouseDown}
                onClick={handleToggle}
              >
                {isRepresentative ? '대표 해제' : '대표'}
              </button>
            ) : null}
            <button
              type="button"
              title="이미지 삭제"
              onMouseDown={stopEditorMouseDown}
              disabled={pos == null}
              onClick={() => selectImage()?.deleteSelection().run()}
            >
              삭제
            </button>
          </div>
        ) : null}
        {selected && enableImageResize && !inRow ? (
          <button
            type="button"
            className="board-editor-image__resize"
            title="이미지 크기 조절"
            aria-label="이미지 크기 조절"
            contentEditable={false}
            onPointerDown={startResize}
          />
        ) : null}
      </div>
    </NodeViewWrapper>
  )
}

export function BoardImageRowView({ node }) {
  const layout = node?.attrs?.['data-layout'] === 'pair' ? 'pair' : 'stack'
  return (
    <NodeViewWrapper className="board-editor-image-row" data-layout={layout}>
      <NodeViewContent className="board-editor-image-row__content" />
    </NodeViewWrapper>
  )
}

export default BoardImageNodeView

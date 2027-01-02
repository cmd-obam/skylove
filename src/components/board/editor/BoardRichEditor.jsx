import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import BoardEditorToolbar from '@/components/board/editor/BoardEditorToolbar'
import { createBoardEditorExtensions } from '@/components/board/editor/boardEditorExtensions'
import { BoardThumbnailSelectContext } from '@/components/board/editor/BoardImageNodeView'
import { resolveBoardEditorFeatures } from '@/components/board/editor/boardEditorFeatures'
import {
  focusOrInsertParagraphAfter,
  insertParagraphBetweenMedia,
  isBoardEditorChromeEvent,
  MEDIA_BLOCK_TYPES,
} from '@/components/board/editor/boardBlockGaps'
import {
  BOARD_IMAGE_ACCEPT,
  BOARD_VIDEO_ACCEPT,
  validateBoardImageFile,
  validateBoardVideoFile,
} from '@/utils/boardFileValidation'
import { sanitizeBoardHtml } from '@/utils/sanitizeBoardHtml'
import './BoardRichEditor.css'

function collectClipboardFiles(clipboardData, kind) {
  const items = Array.from(clipboardData?.items || [])
  return items
    .filter((item) => item.type.startsWith(`${kind}/`))
    .map((item) => item.getAsFile())
    .filter(Boolean)
}

function collectDroppedFiles(dataTransfer, kind) {
  return Array.from(dataTransfer?.files || []).filter((file) => file.type.startsWith(`${kind}/`))
}

function findImagePosBySrc(editor, src) {
  let found = null
  editor.state.doc.descendants((node, pos) => {
    if (found != null) {
      return false
    }
    if (node.type.name === 'image' && node.attrs.src === src) {
      found = pos
      return false
    }
    return true
  })
  return found
}

function BoardRichEditor({
  value = '',
  onChange,
  onUploadImage,
  onUploadVideo,
  thumbnailSrc = null,
  onSelectThumbnail,
  placeholder = '내용을 입력해 주세요.',
  disabled = false,
  stickyToolbar = false,
  showCharacterCount = false,
  hideMediaTools = false,
  features,
  sanitizeHtml = sanitizeBoardHtml,
  onEditorReady,
  onBusyChange,
}) {
  const fileInputRef = useRef(null)
  const videoInputRef = useRef(null)
  const replaceInputRef = useRef(null)
  const editorRef = useRef(null)
  const savedSelectionRef = useRef(null)
  const replacePosRef = useRef(null)
  const lastEmittedRef = useRef(value || '')
  const composingRef = useRef(false)
  const [uploading, setUploading] = useState(false)
  const [uploadLabel, setUploadLabel] = useState('')
  const [error, setError] = useState('')
  const [failedUploads, setFailedUploads] = useState([])
  const onChangeRef = useRef(onChange)
  const onBusyChangeRef = useRef(onBusyChange)

  useEffect(() => {
    onChangeRef.current = onChange
    onBusyChangeRef.current = onBusyChange
  }, [onChange, onBusyChange])

  const resolvedFeatures = useMemo(
    () => resolveBoardEditorFeatures(features, hideMediaTools),
    [features, hideMediaTools],
  )
  const mediaHidden = !resolvedFeatures.enableImage && !resolvedFeatures.enableYoutube && !resolvedFeatures.enableVideo
  const toolbarSticky = stickyToolbar || resolvedFeatures.stickyToolbar

  const rememberSelection = useCallback((editorInstance) => {
    if (!editorInstance) {
      return
    }
    savedSelectionRef.current = {
      from: editorInstance.state.selection.from,
      to: editorInstance.state.selection.to,
    }
  }, [])

  const restoreSelection = useCallback((editorInstance) => {
    const saved = savedSelectionRef.current
    if (!editorInstance || !saved) {
      return
    }
    const size = editorInstance.state.doc.content.size
    const from = Math.max(0, Math.min(saved.from, size))
    const to = Math.max(from, Math.min(saved.to, size))
    editorInstance.commands.setTextSelection({ from, to })
  }, [])

  const emitBusy = useCallback((busy) => {
    setUploading(busy)
    onBusyChangeRef.current?.(busy)
  }, [])

  const replaceImageSrc = useCallback((editorInstance, fromSrc, toSrc) => {
    const pos = findImagePosBySrc(editorInstance, fromSrc)
    if (pos == null) {
      return false
    }
    const node = editorInstance.state.doc.nodeAt(pos)
    if (!node) {
      return false
    }
    editorInstance.view.dispatch(
      editorInstance.state.tr.setNodeMarkup(pos, undefined, {
        ...node.attrs,
        src: toSrc,
      }),
    )
    return true
  }, [])

  const removeImageBySrc = useCallback((editorInstance, src) => {
    const pos = findImagePosBySrc(editorInstance, src)
    if (pos == null) {
      return
    }
    const node = editorInstance.state.doc.nodeAt(pos)
    if (!node) {
      return
    }
    editorInstance.view.dispatch(editorInstance.state.tr.delete(pos, pos + node.nodeSize))
  }, [])

  const uploadAndInsertImages = useCallback(
    async (editorInstance, files, { restore = true } = {}) => {
      if (!editorInstance || !resolvedFeatures.enableImage || !onUploadImage) {
        return
      }

      const queue = resolvedFeatures.enableMultipleImages ? files : files.slice(0, 1)
      if (queue.length === 0) {
        return
      }

      if (restore) {
        restoreSelection(editorInstance)
      }

      emitBusy(true)
      setError('')
      const failures = []

      for (let index = 0; index < queue.length; index += 1) {
        const file = queue[index]
        setUploadLabel(`이미지 업로드 중 ${index + 1} / ${queue.length}`)

        const validation = validateBoardImageFile(file)
        if (!validation.success) {
          failures.push({ file, message: validation.message })
          continue
        }

        const previewUrl = URL.createObjectURL(file)
        editorInstance
          .chain()
          .setImage({
            src: previewUrl,
            alt: file.name,
            width: '100%',
            'data-align': 'center',
            'data-layout': 'stack',
          })
          .run()

        try {
          const result = await onUploadImage(file)
          if (!result?.success || !result.url) {
            removeImageBySrc(editorInstance, previewUrl)
            failures.push({ file, message: result?.message || '이미지 업로드에 실패했습니다.' })
          } else {
            replaceImageSrc(editorInstance, previewUrl, result.url)
          }
        } catch (uploadError) {
          removeImageBySrc(editorInstance, previewUrl)
          failures.push({ file, message: uploadError.message || '이미지 업로드에 실패했습니다.' })
        } finally {
          URL.revokeObjectURL(previewUrl)
        }
      }

      setFailedUploads(failures)
      if (failures.length > 0) {
        setError(failures[0].message)
      }
      setUploadLabel('')
      emitBusy(false)
    },
    [
      emitBusy,
      onUploadImage,
      removeImageBySrc,
      replaceImageSrc,
      resolvedFeatures.enableImage,
      resolvedFeatures.enableMultipleImages,
      restoreSelection,
    ],
  )

  const uploadAndInsertVideo = useCallback(
    async (editorInstance, file) => {
      if (!file || !onUploadVideo || !editorInstance || !resolvedFeatures.enableVideo) {
        return
      }

      const validation = validateBoardVideoFile(file)
      if (!validation.success) {
        setError(validation.message)
        return
      }

      restoreSelection(editorInstance)
      emitBusy(true)
      setUploadLabel('동영상 업로드 중…')
      setError('')

      try {
        const result = await onUploadVideo(file)
        if (!result?.success || !result.url) {
          setError(result?.message || '동영상 업로드에 실패했습니다.')
          return
        }

        editorInstance
          .chain()
          .insertContent({
            type: 'boardVideo',
            attrs: { src: result.url, title: file.name },
          })
          .run()
      } catch (uploadError) {
        setError(uploadError.message || '동영상 업로드에 실패했습니다.')
      } finally {
        setUploadLabel('')
        emitBusy(false)
      }
    },
    [emitBusy, onUploadVideo, resolvedFeatures.enableVideo, restoreSelection],
  )

  const editor = useEditor({
    extensions: createBoardEditorExtensions({ placeholder }),
    content: value || '',
    editable: !disabled,
    onUpdate: ({ editor: current }) => {
      const html = current.getHTML()
      lastEmittedRef.current = html
      onChangeRef.current?.(html)
    },
    editorProps: {
      attributes: {
        class: 'board-editor__content',
      },
      transformPastedHTML: (html) => sanitizeHtml(html),
      handleKeyDown: (view, event) => {
        if (isBoardEditorChromeEvent(event)) {
          return false
        }

        if (event.key === 'Escape') {
          const { selection } = view.state
          if (selection instanceof NodeSelection) {
            view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(selection.from))))
          }
          return false
        }

        const { selection } = view.state
        if (!(selection instanceof NodeSelection) || !MEDIA_BLOCK_TYPES.has(selection.node.type.name)) {
          return false
        }

        if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) {
          return false
        }

        if (event.key !== 'Enter' && event.key !== 'Process' && event.key !== 'Unidentified' && event.key.length !== 1) {
          return false
        }

        const typed = event.key.length === 1 && event.key !== 'Process' && event.key !== 'Unidentified' ? event.key : ''
        const tr = focusOrInsertParagraphAfter(view.state, selection.from, typed)
        if (!tr) {
          return false
        }

        event.preventDefault()
        view.dispatch(tr)
        return true
      },
      handleClick: (view, pos) => {
        const tr = insertParagraphBetweenMedia(view.state, pos)
        if (!tr) {
          return false
        }
        view.dispatch(tr)
        return true
      },
      handleDOMEvents: {
        compositionstart: () => {
          composingRef.current = true
          return false
        },
        compositionend: (view, event) => {
          composingRef.current = false
          if (isBoardEditorChromeEvent(event)) {
            return false
          }

          const { selection } = view.state
          const text = event.data || ''
          if (!text || !(selection instanceof NodeSelection) || !MEDIA_BLOCK_TYPES.has(selection.node.type.name)) {
            return false
          }

          const tr = focusOrInsertParagraphAfter(view.state, selection.from, text)
          if (!tr) {
            return false
          }

          view.dispatch(tr)
          return true
        },
      },
      handlePaste: (view, event) => {
        const currentEditor = editorRef.current
        if (!currentEditor) {
          return false
        }

        if (event.shiftKey && (event.ctrlKey || event.metaKey)) {
          const text = event.clipboardData?.getData('text/plain') || ''
          event.preventDefault()
          currentEditor.chain().focus().insertContent(text.replace(/\n/g, '<br>')).run()
          return true
        }

        const imageFiles = collectClipboardFiles(event.clipboardData, 'image')
        const videoFiles = collectClipboardFiles(event.clipboardData, 'video')

        if (resolvedFeatures.enableImage && imageFiles.length > 0) {
          event.preventDefault()
          rememberSelection(currentEditor)
          uploadAndInsertImages(currentEditor, imageFiles, { restore: false })
          return true
        }

        if (resolvedFeatures.enableVideo && videoFiles.length > 0) {
          event.preventDefault()
          rememberSelection(currentEditor)
          uploadAndInsertVideo(currentEditor, videoFiles[0])
          return true
        }

        return false
      },
      handleDrop: (view, event) => {
        const currentEditor = editorRef.current
        if (!currentEditor) {
          return false
        }

        const imageFiles = collectDroppedFiles(event.dataTransfer, 'image')
        const videoFiles = collectDroppedFiles(event.dataTransfer, 'video')
        if (imageFiles.length === 0 && videoFiles.length === 0) {
          return false
        }

        event.preventDefault()
        const coords = view.posAtCoords({ left: event.clientX, top: event.clientY })
        if (coords) {
          currentEditor.commands.setTextSelection(coords.pos)
        }
        rememberSelection(currentEditor)

        if (resolvedFeatures.enableImage && imageFiles.length > 0) {
          uploadAndInsertImages(currentEditor, imageFiles, { restore: false })
          return true
        }

        if (resolvedFeatures.enableVideo && videoFiles[0]) {
          uploadAndInsertVideo(currentEditor, videoFiles[0])
          return true
        }

        return false
      },
    },
  })

  const handleReplaceImage = useCallback((pos) => {
    replacePosRef.current = pos
    replaceInputRef.current?.click()
  }, [])

  const thumbnailContextValue = useMemo(
    () => ({
      thumbnailSrc,
      onSelectThumbnail: resolvedFeatures.enableThumbnail ? onSelectThumbnail ?? null : null,
      onReplaceImage: resolvedFeatures.enableImage ? handleReplaceImage : null,
      enableImageResize: resolvedFeatures.enableImageResize,
      enableImageReorder: resolvedFeatures.enableImageReorder,
    }),
    [
      handleReplaceImage,
      onSelectThumbnail,
      resolvedFeatures.enableImage,
      resolvedFeatures.enableImageReorder,
      resolvedFeatures.enableImageResize,
      resolvedFeatures.enableThumbnail,
      thumbnailSrc,
    ],
  )

  useEffect(() => {
    editorRef.current = editor
    onEditorReady?.(editor)
  }, [editor, onEditorReady])

  useEffect(() => {
    if (!editor) {
      return
    }

    if (composingRef.current || editor.view.composing) {
      return
    }

    const incoming = value || ''
    if (incoming === lastEmittedRef.current) {
      return
    }

    const current = editor.getHTML()
    if (incoming !== current) {
      editor.commands.setContent(incoming, { emitUpdate: false })
    }
    lastEmittedRef.current = incoming
  }, [editor, value])

  useEffect(() => {
    if (!editor) {
      return
    }

    editor.setEditable(!disabled)
  }, [editor, disabled])

  const handleInsertImageClick = () => {
    rememberSelection(editor)
    fileInputRef.current?.click()
  }

  const handleInsertVideoClick = () => {
    rememberSelection(editor)
    videoInputRef.current?.click()
  }

  const handleFileChange = async (event, kind) => {
    const files = Array.from(event.target.files || [])
    event.target.value = ''

    if (files.length === 0 || !editor) {
      return
    }

    if (kind === 'video') {
      await uploadAndInsertVideo(editor, files[0])
      return
    }

    await uploadAndInsertImages(editor, files)
  }

  const handleReplaceChange = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    const pos = replacePosRef.current
    replacePosRef.current = null

    if (!file || !editor || pos == null || !onUploadImage) {
      return
    }

    const validation = validateBoardImageFile(file)
    if (!validation.success) {
      setError(validation.message)
      return
    }

    emitBusy(true)
    setUploadLabel('이미지 교체 중…')
    setError('')

    try {
      const result = await onUploadImage(file)
      if (!result?.success || !result.url) {
        setError(result?.message || '이미지 교체에 실패했습니다.')
        return
      }

      const node = editor.state.doc.nodeAt(pos)
      if (node?.type.name === 'image') {
        editor.view.dispatch(
          editor.state.tr.setNodeMarkup(pos, undefined, {
            ...node.attrs,
            src: result.url,
            alt: file.name,
          }),
        )
      }
    } catch (uploadError) {
      setError(uploadError.message || '이미지 교체에 실패했습니다.')
    } finally {
      setUploadLabel('')
      emitBusy(false)
    }
  }

  const retryFailedUpload = async (item) => {
    if (!editor) {
      return
    }
    setFailedUploads((current) => current.filter((candidate) => candidate !== item))
    await uploadAndInsertImages(editor, [item.file], { restore: false })
  }

  return (
    <BoardThumbnailSelectContext.Provider value={thumbnailContextValue}>
      <div
        className={`board-editor${disabled ? ' board-editor--disabled' : ''}${toolbarSticky ? ' board-editor--sticky' : ''}${
          resolvedFeatures.autoHeight ? ' board-editor--auto-height' : ''
        }`}
      >
        <BoardEditorToolbar
          editor={editor}
          onInsertImage={handleInsertImageClick}
          onInsertVideo={handleInsertVideoClick}
          uploading={uploading}
          hideMediaTools={mediaHidden}
          features={resolvedFeatures}
        />
        <EditorContent editor={editor} />
        <input
          ref={fileInputRef}
          type="file"
          accept={BOARD_IMAGE_ACCEPT}
          multiple={resolvedFeatures.enableMultipleImages}
          className="board-editor__file-input"
          onChange={(event) => handleFileChange(event, 'image')}
        />
        <input
          ref={videoInputRef}
          type="file"
          accept={BOARD_VIDEO_ACCEPT}
          className="board-editor__file-input"
          onChange={(event) => handleFileChange(event, 'video')}
        />
        <input
          ref={replaceInputRef}
          type="file"
          accept={BOARD_IMAGE_ACCEPT}
          className="board-editor__file-input"
          onChange={handleReplaceChange}
        />
        {uploadLabel ? <p className="board-editor__status">{uploadLabel}</p> : null}
        {error ? <p className="board-editor__error">{error}</p> : null}
        {failedUploads.length > 0 ? (
          <ul className="board-editor__failures">
            {failedUploads.map((item) => (
              <li key={`${item.file.name}-${item.file.size}-${item.file.lastModified}`}>
                <span>{item.file.name}: {item.message}</span>
                <button type="button" onClick={() => retryFailedUpload(item)}>다시 시도</button>
                <button
                  type="button"
                  onClick={() => setFailedUploads((current) => current.filter((candidate) => candidate !== item))}
                >
                  제거
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {showCharacterCount && editor ? (
          <p className="board-editor__count">
            글자 수 (공백 포함) {editor.getText().length}
            {' · '}
            공백 제외 {editor.getText().replace(/\s+/g, '').length}
          </p>
        ) : null}
      </div>
    </BoardThumbnailSelectContext.Provider>
  )
}

export default BoardRichEditor

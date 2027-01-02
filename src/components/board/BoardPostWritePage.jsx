import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import BoardPageHeader from '@/components/board/BoardPageHeader'
import BoardRichEditor from '@/components/board/editor/BoardRichEditor'
import BoardThumbnailField from '@/components/board/BoardThumbnailField'
import BoardAttachmentField from '@/components/board/BoardAttachmentField'
import SundayBulletinEditor from '@/components/churchNews/SundayBulletinEditor'
import { useAuth } from '@/contexts/AuthContext'
import { useUnsavedLeaveGuard } from '@/hooks/useUnsavedLeaveGuard'
import { canEditPost } from '@/services/auth/roles'
import {
  createBoardPost,
  fetchBoardPost,
  updateBoardPost,
} from '@/services/board/posts'
import {
  buildBoardCmsStoragePath,
  deleteBoardFiles,
  uploadBoardFile,
} from '@/services/board/storage'
import { AUTOCOMPLETE_OFF } from '@/constants/autocomplete'
import {
  computeHasImage,
  extractStoragePathFromPublicUrl,
  getFirstContentImageSrc,
} from '@/utils/boardContentImages'
import { resizeImageFile, resizeThumbnailFile } from '@/utils/resizeImageFile'
import { isBoardHtmlEmpty, prepareBoardImagesForEditor, sanitizeBoardHtml } from '@/utils/sanitizeBoardHtml'
import {
  createEmptySundayBulletinWeekly,
  getSundayBulletinDefaultThumbnailUrl,
  isSundayBulletinDefaultThumbnail,
  parseSundayBulletinWeekly,
  serializeSundayBulletinWeekly,
} from '@/utils/sundayBulletin'
import {
  SUNDAY_BULLETIN_TEMPLATE_V1,
  SUNDAY_BULLETIN_TEMPLATE_V2,
} from '@/data/sundayBulletinFixed'
import { getPublicDisplayName } from '@/utils/getPublicDisplayName'
import { boardPostPublicId, getBoardPostCanonicalPath } from '@/utils/boardPostRef'
import {
  formatKoreaScheduleMessage,
  getKoreaDateString,
  isScheduleInFuture,
  isoToKoreaDateTimeParts,
  koreaDateTimeToIso,
} from '@/utils/koreaDateTime'
import { resolveYouTubeMedia } from '@/utils/youtube'
import '@/pages/ChurchNews.css'
import '@/pages/MemberManagement.css'
import '@/components/churchNews/SundayBulletinForm.css'

function mapBoardWriteErrorMessage(message) {
  if (!message) {
    return '게시글 등록 중 오류가 발생했습니다.'
  }

  if (
    message.includes('Could not find the table') ||
    message.includes('schema cache') ||
    message.includes('board_posts') ||
    message.includes('board_post_meta') ||
    message.includes('ensure_board_post_meta') ||
    message.includes('has_image') ||
    message.includes('attachments') ||
    message.includes('youtube_url') ||
    message.includes('post_type')
  ) {
    return '게시판 DB가 아직 준비되지 않았습니다. Supabase에 CMS 마이그레이션(019)을 먼저 적용해 주세요.'
  }

  return message
}

async function uploadCmsFile(kind, postType, postId, file) {
  const path = buildBoardCmsStoragePath(kind, postType, postId, file.name)
  return uploadBoardFile(path, file, postType)
}

function BoardPostWritePage({
  postType,
  pageTitle,
  formTitle,
  listPath,
  detailPathPrefix,
  mode = 'create',
  postId = null,
  writeVariant = 'default',
  enableBulletinTemplate = false,
}) {
  const navigate = useNavigate()
  const { profile, user, effectiveUserId } = useAuth()
  const currentUserId = effectiveUserId ?? user?.id
  const isEdit = mode === 'edit'
  const isVideoWrite = writeVariant === 'video'
  const isAlbumWrite = postType === 'album'
  const acceptsYoutube = isVideoWrite || isAlbumWrite
  const canUseBulletin = enableBulletinTemplate && !isVideoWrite

  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [youtubeUrl, setYoutubeUrl] = useState('')
  const [bulletinMode, setBulletinMode] = useState(false)
  const [weekly, setWeekly] = useState(() => createEmptySundayBulletinWeekly())
  const [thumbnailState, setThumbnailState] = useState(null)
  const [attachments, setAttachments] = useState([])
  const [removedPaths, setRemovedPaths] = useState([])
  const [legacyImages, setLegacyImages] = useState([])
  const [loadingPost, setLoadingPost] = useState(isEdit)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [editorBusy, setEditorBusy] = useState(false)
  const [schedulePanelOpen, setSchedulePanelOpen] = useState(false)
  const [scheduleDate, setScheduleDate] = useState(() => getKoreaDateString())
  const [scheduleTime, setScheduleTime] = useState('11:00')
  const [scheduleError, setScheduleError] = useState('')
  const [initialSnapshot, setInitialSnapshot] = useState(
    JSON.stringify({
      title: '',
      content: '',
      youtubeUrl: '',
      bulletinMode: false,
      weekly: createEmptySundayBulletinWeekly(),
      thumbnail: null,
      attachments: [],
    }),
  )
  const draftPostIdRef = useRef(isEdit ? postId : crypto.randomUUID())
  const draftUploadedPathsRef = useRef([])

  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        title,
        content,
        youtubeUrl,
        bulletinMode,
        weekly,
        thumbnail: thumbnailState
          ? {
              existingUrl: thumbnailState.existingUrl ?? null,
              hasFile: Boolean(thumbnailState.file),
            }
          : null,
        attachments: attachments.map((item) => ({
          key: item.key,
          name: item.name,
          url: item.url ?? null,
          hasFile: Boolean(item.file),
        })),
      }),
    [attachments, bulletinMode, content, thumbnailState, title, weekly, youtubeUrl],
  )

  const isDirty = !loadingPost && currentSnapshot !== initialSnapshot

  const cleanupDraftUploads = async () => {
    const paths = draftUploadedPathsRef.current.filter(Boolean)
    draftUploadedPathsRef.current = []

    if (paths.length > 0 && !isEdit) {
      await deleteBoardFiles(paths, postType)
    }
  }

  const {
    isLeaveModalOpen,
    cancelLeave,
    confirmLeave,
    allowNavigation,
    requestNavigation,
  } = useUnsavedLeaveGuard({
    isDirty,
    onConfirmLeave: () => {
      void cleanupDraftUploads()
    },
  })

  useEffect(() => {
    if (!isEdit || !postId) {
      return undefined
    }

    let isMounted = true

    async function loadPost() {
      const result = await fetchBoardPost(postType, postId)

      if (!isMounted) {
        return
      }

      if (!result.success || !result.post) {
        setError(result.message || '게시글을 불러올 수 없습니다.')
        setLoadingPost(false)
        return
      }

      if (!canEditPost(profile, result.post, currentUserId)) {
        setError('이 게시글을 수정할 권한이 없습니다.')
        setLoadingPost(false)
        return
      }

      const canonicalPath = getBoardPostCanonicalPath(result.post, postId, {
        mode: 'edit',
        routePostType: postType,
      })

      if (canonicalPath) {
        navigate(canonicalPath, { replace: true })
        return
      }

      draftPostIdRef.current = result.post.id

      const post = result.post
      const parsedBulletin =
        canUseBulletin ? parseSundayBulletinWeekly(post.content) : null

      const editableContent = parsedBulletin
        ? post.content || ''
        : prepareBoardImagesForEditor(post.content || '')

      setTitle(post.title)
      setContent(editableContent)
      setYoutubeUrl(post.youtubeUrl || '')
      setBulletinMode(Boolean(parsedBulletin))
      setWeekly(parsedBulletin || createEmptySundayBulletinWeekly())
      setLegacyImages(post.images ?? [])

      if (post.status === 'scheduled' && post.scheduledAt) {
        const parts = isoToKoreaDateTimeParts(post.scheduledAt)
        if (parts.date) {
          setScheduleDate(parts.date)
        }
        if (parts.time) {
          setScheduleTime(parts.time)
        }
      }

      let loadedThumbnail = null

      if (parsedBulletin) {
        const storedThumb = post.thumbnail || ''
        const useDefault = !storedThumb || isSundayBulletinDefaultThumbnail(storedThumb)
        const thumbUrl = useDefault ? getSundayBulletinDefaultThumbnailUrl() : storedThumb
        loadedThumbnail = {
          file: null,
          previewUrl: useDefault ? thumbUrl : null,
          existingUrl: thumbUrl,
          existingPath: useDefault ? null : extractStoragePathFromPublicUrl(storedThumb),
          fromContent: false,
          fromBulletinDefault: useDefault,
        }
      } else if (post.thumbnail) {
        const contentHasThumb = (post.content || '').includes(post.thumbnail)
        loadedThumbnail = {
          file: null,
          previewUrl: null,
          existingUrl: post.thumbnail,
          existingPath: contentHasThumb
            ? null
            : extractStoragePathFromPublicUrl(post.thumbnail),
          fromContent: contentHasThumb,
          fromBulletinDefault: false,
        }
      }

      setThumbnailState(loadedThumbnail)

      setAttachments(
        (post.attachments ?? []).map((file, index) => ({
          key: file.key || file.path || file.url || `existing-${index}`,
          file: null,
          name: file.name,
          size: file.size,
          mime: file.mime,
          url: file.url,
          path: file.path,
        })),
      )

      setInitialSnapshot(
        JSON.stringify({
          title: post.title || '',
          content: editableContent,
          youtubeUrl: post.youtubeUrl || '',
          bulletinMode: Boolean(parsedBulletin),
          weekly: parsedBulletin || createEmptySundayBulletinWeekly(),
          thumbnail: loadedThumbnail
            ? { existingUrl: loadedThumbnail.existingUrl, hasFile: false }
            : null,
          attachments: (post.attachments ?? []).map((file, index) => ({
            key: file.key || file.path || file.url || `existing-${index}`,
            name: file.name,
            url: file.url ?? null,
            hasFile: false,
          })),
        }),
      )

      setLoadingPost(false)
    }

    loadPost()

    return () => {
      isMounted = false
    }
  }, [canUseBulletin, isEdit, navigate, postId, postType, profile, currentUserId])

  const handleLoadBulletinTemplate = (templateVersion = SUNDAY_BULLETIN_TEMPLATE_V1) => {
    if (!canUseBulletin) {
      return
    }

    const hasExistingContent =
      bulletinMode ||
      Boolean(content && !isBoardHtmlEmpty(sanitizeBoardHtml(content)))

    if (hasExistingContent) {
      const confirmed = window.confirm(
        '주보 서식을 불러오면 현재 작성 중인 내용이 주보 템플릿으로 바뀝니다. 계속할까요?',
      )
      if (!confirmed) {
        return
      }
    }

    const nextWeekly = createEmptySundayBulletinWeekly({ templateVersion })
    setWeekly(nextWeekly)
    setBulletinMode(true)
    setContent(serializeSundayBulletinWeekly(nextWeekly))
    if (!thumbnailState?.file && !thumbnailState?.existingUrl) {
      const defaultThumb = getSundayBulletinDefaultThumbnailUrl()
      setThumbnailState({
        file: null,
        previewUrl: defaultThumb,
        existingUrl: defaultThumb,
        existingPath: null,
        fromContent: false,
        fromBulletinDefault: true,
      })
    }
    setError('')
  }

  const handleClearBulletinTemplate = () => {
    const confirmed = window.confirm(
      '주보 서식을 닫고 일반 글쓰기 내용으로 전환할까요? 입력한 주보 내용은 사라집니다.',
    )
    if (!confirmed) {
      return
    }

    setBulletinMode(false)
    setWeekly(createEmptySundayBulletinWeekly())
    setContent('')
    if (
      thumbnailState?.fromBulletinDefault ||
      isSundayBulletinDefaultThumbnail(thumbnailState?.existingUrl)
    ) {
      setThumbnailState(null)
    }
    setError('')
  }

  const handleWeeklyChange = (nextWeekly) => {
    setWeekly(nextWeekly)
    setContent(serializeSundayBulletinWeekly(nextWeekly))
  }

  const handleThumbnailChange = (next) => {
    // 별도 업로드한 대표이미지만 삭제 대상. 본문 이미지를 대표로 고른 경우는 파일 삭제하지 않음.
    if (thumbnailState?.existingPath && !thumbnailState?.fromContent) {
      setRemovedPaths((current) => [...current, thumbnailState.existingPath])
    }

    if (thumbnailState?.previewUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(thumbnailState.previewUrl)
    }

    setThumbnailState(next)
  }

  const handleSelectContentThumbnail = (imageSrc) => {
    if (!imageSrc) {
      handleThumbnailChange(null)
      return
    }

    if (thumbnailState?.previewUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(thumbnailState.previewUrl)
    }

    if (thumbnailState?.existingPath && !thumbnailState?.fromContent) {
      setRemovedPaths((current) => [...current, thumbnailState.existingPath])
    }

    setThumbnailState({
      file: null,
      previewUrl: imageSrc,
      existingUrl: imageSrc,
      existingPath: null,
      fromContent: true,
    })
  }

  const handleAttachmentsChange = (next) => {
    const removed = attachments.filter(
      (item) => item.path && !next.some((candidate) => candidate.key === item.key),
    )

    if (removed.length > 0) {
      setRemovedPaths((current) => [
        ...current,
        ...removed.map((item) => item.path).filter(Boolean),
      ])
    }

    setAttachments(next)
  }

  const handleUploadEditorImage = async (file) => {
    const postIdForUpload = draftPostIdRef.current
    const resized = await resizeImageFile(file, { maxWidth: 1600, maxHeight: 1600 })
    const result = await uploadCmsFile('image', postType, postIdForUpload, resized)

    if (result?.path && !isEdit) {
      draftUploadedPathsRef.current.push(result.path)
    }

    return result
  }

  const handleUploadEditorVideo = async (file) => {
    const postIdForUpload = draftPostIdRef.current
    const result = await uploadCmsFile('video', postType, postIdForUpload, file)

    if (result?.path && !isEdit) {
      draftUploadedPathsRef.current.push(result.path)
    }

    return result
  }

  const savePost = async ({ status = 'public', scheduledAt = null } = {}) => {
    setError('')
    setScheduleError('')

    const trimmedTitle = title.trim()
    const trimmedYoutubeUrl = youtubeUrl.trim()
    const bulletinContent = bulletinMode
      ? serializeSundayBulletinWeekly(weekly)
      : null
    const sanitizedContent = bulletinMode
      ? bulletinContent
      : sanitizeBoardHtml(content)

    if (editorBusy) {
      setError('이미지 업로드가 끝난 뒤 저장해 주세요.')
      return
    }

    if (!bulletinMode && /(?:src|href)=["']blob:/i.test(String(content || ''))) {
      setError('업로드가 끝나지 않은 이미지가 있습니다. 완료된 뒤 다시 저장해 주세요.')
      return
    }

    if (!trimmedTitle) {
      setError('제목을 입력해 주세요.')
      return
    }

    if (bulletinMode) {
      if (!String(weekly.seasonWeek ?? '').trim()) {
        setError('성령강림절 후 제 ○○주(주차 숫자)를 입력해 주세요.')
        return
      }
    } else if (!isVideoWrite && isBoardHtmlEmpty(sanitizedContent) && !(isAlbumWrite && trimmedYoutubeUrl)) {
      setError('내용 또는 이미지를 입력해 주세요.')
      return
    }

    let youtubeMedia = null

    if (acceptsYoutube && trimmedYoutubeUrl) {
      youtubeMedia = resolveYouTubeMedia(trimmedYoutubeUrl)

      if (!youtubeMedia) {
        setError('올바른 유튜브 링크를 입력해 주세요.')
        return
      }
    } else if (isVideoWrite) {
      setError('올바른 유튜브 링크를 입력해 주세요.')
      return
    }

    const isScheduled = status === 'scheduled'
    if (isScheduled) {
      if (!scheduledAt || !isScheduleInFuture(scheduledAt)) {
        setScheduleError('현재 시간 이후의 날짜와 시간을 선택해주세요.')
        return
      }
    }

    setSubmitting(true)

    const writer = getPublicDisplayName(profile, { fallback: '관리자' })
    const targetPostId = draftPostIdRef.current
    const uploadedPaths = []

    try {
      let thumbnailUrl = thumbnailState?.existingUrl ?? null
      let thumbnailPath = thumbnailState?.existingPath ?? null

      if (thumbnailState?.file) {
        const resizedThumb = await resizeThumbnailFile(thumbnailState.file)
        const uploadResult = await uploadCmsFile('thumbnail', postType, targetPostId, resizedThumb)

        if (!uploadResult.success) {
          setError(uploadResult.message)
          setSubmitting(false)
          return
        }

        thumbnailUrl = uploadResult.url
        thumbnailPath = uploadResult.path
        uploadedPaths.push(uploadResult.path)
      }

      if (!thumbnailUrl && !isVideoWrite && !bulletinMode) {
        thumbnailUrl = getFirstContentImageSrc(sanitizedContent)
      }

      if ((isVideoWrite || isAlbumWrite) && !thumbnailUrl && youtubeMedia) {
        thumbnailUrl = youtubeMedia.thumbnail
      }

      if (bulletinMode && !thumbnailUrl) {
        thumbnailUrl = getSundayBulletinDefaultThumbnailUrl()
      }

      const attachmentsPayload = []

      for (const item of attachments) {
        if (item.url && item.path) {
          attachmentsPayload.push({
            url: item.url,
            path: item.path,
            name: item.name,
            size: item.size ?? null,
            mime: item.mime || null,
          })
          continue
        }

        if (item.url && !item.file) {
          attachmentsPayload.push({
            url: item.url,
            path: item.path || null,
            name: item.name,
            size: item.size ?? null,
            mime: item.mime || null,
          })
          continue
        }

        if (!item.file) {
          continue
        }

        const uploadResult = await uploadCmsFile('file', postType, targetPostId, item.file)

        if (!uploadResult.success) {
          if (uploadedPaths.length > 0) {
            await deleteBoardFiles(uploadedPaths, postType)
          }

          setError(uploadResult.message)
          setSubmitting(false)
          return
        }

        uploadedPaths.push(uploadResult.path)
        attachmentsPayload.push({
          url: uploadResult.url,
          path: uploadResult.path,
          name: item.name,
          size: item.file.size,
          mime: item.file.type || null,
        })
      }

      const hasImage = computeHasImage({
        contentHtml: bulletinMode ? '' : sanitizedContent,
        thumbnail: thumbnailUrl,
        images: legacyImages,
      })

      const firstAttachment = attachmentsPayload[0] ?? null

      const payload = {
        title: trimmedTitle,
        content: sanitizedContent,
        attachmentUrl: firstAttachment?.url ?? null,
        attachmentName: firstAttachment?.name ?? null,
        attachments: attachmentsPayload,
        images: legacyImages.map((image) => ({
          url: image.src,
          path: image.path,
          alt: image.alt || '',
          name: image.name || '',
        })),
        thumbnail: thumbnailUrl,
        hasImage,
        youtubeUrl: acceptsYoutube ? (youtubeMedia?.youtubeUrl ?? null) : null,
        status: isScheduled ? 'scheduled' : 'public',
        scheduledAt: isScheduled ? scheduledAt : null,
      }

      // Keep thumbnail path for delete cleanup tracking (unused var ok via void)
      void thumbnailPath

      const result = isEdit
        ? await updateBoardPost(postType, targetPostId, payload)
        : await createBoardPost({
            postType,
            id: targetPostId,
            writer,
            ...payload,
          })

      if (!result.success) {
        if (!isEdit && uploadedPaths.length > 0) {
          await deleteBoardFiles(uploadedPaths, postType)
        }

        setError(mapBoardWriteErrorMessage(result.message))
        setSubmitting(false)
        return
      }

      if (removedPaths.length > 0) {
        await deleteBoardFiles(removedPaths, postType)
      }

      draftUploadedPathsRef.current = []
      allowNavigation()

      if (isScheduled) {
        window.alert(formatKoreaScheduleMessage(scheduledAt))
        navigate(listPath)
        return
      }

      window.alert(isEdit ? '게시글이 수정되었습니다.' : '게시글이 등록되었습니다.')
      navigate(`${detailPathPrefix}/${boardPostPublicId(result.post)}`)
    } catch (submitError) {
      if (!isEdit && uploadedPaths.length > 0) {
        await deleteBoardFiles(uploadedPaths, postType)
      }

      setError(submitError.message || '게시글 저장 중 오류가 발생했습니다.')
      setSubmitting(false)
    }
  }

  const handleSubmit = (event) => {
    event.preventDefault()

    if (schedulePanelOpen) {
      handleConfirmSchedule()
      return
    }

    void savePost({ status: 'public', scheduledAt: null })
  }

  const handleOpenSchedulePanel = () => {
    setError('')
    setScheduleError('')
    setSchedulePanelOpen(true)
  }

  const handleCancelSchedulePanel = () => {
    setScheduleError('')
    setSchedulePanelOpen(false)
  }

  const handleConfirmSchedule = () => {
    const iso = koreaDateTimeToIso(scheduleDate, scheduleTime)

    if (!iso || !isScheduleInFuture(iso)) {
      setScheduleError('현재 시간 이후의 날짜와 시간을 선택해주세요.')
      return
    }

    void savePost({ status: 'scheduled', scheduledAt: iso })
  }

  if (loadingPost) {
    return null
  }

  const youtubePreview = acceptsYoutube ? resolveYouTubeMedia(youtubeUrl) : null

  return (
    <div className="church-news-page">
      <BoardPageHeader title={pageTitle} showDivider />

      <form className="board-write-form" onSubmit={handleSubmit} noValidate autoComplete="off">
        <h2 className="board-write-form__title">{formTitle}</h2>

        <div className="board-write-form__field">
          <label htmlFor="board-write-title" className="board-write-form__label">
            제목
          </label>
          <input
            id="board-write-title"
            type="text"
            className="board-write-form__input"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            disabled={submitting}
            required
            autoComplete={AUTOCOMPLETE_OFF}
          />
        </div>

        {acceptsYoutube && (
          <div className="board-write-form__field">
            <label htmlFor="board-write-youtube" className="board-write-form__label">
              유튜브 링크{isAlbumWrite ? ' (선택)' : ''}
            </label>
            <input
              id="board-write-youtube"
              type="url"
              className="board-write-form__input"
              value={youtubeUrl}
              onChange={(event) => setYoutubeUrl(event.target.value)}
              disabled={submitting}
              placeholder="https://www.youtube.com/watch?v=..."
              required={isVideoWrite}
              autoComplete={AUTOCOMPLETE_OFF}
            />
            {youtubePreview?.thumbnail && (
              <div className="board-write-form__youtube-preview">
                <img src={youtubePreview.thumbnail} alt="유튜브 썸네일 미리보기" />
              </div>
            )}
          </div>
        )}

        <div className="board-write-form__field">
          <span className="board-write-form__label">내용{isVideoWrite ? ' (선택)' : ''}</span>
          {bulletinMode ? (
            <SundayBulletinEditor
              weekly={weekly}
              onChange={handleWeeklyChange}
              disabled={submitting}
            />
          ) : (
            <BoardRichEditor
              value={content}
              onChange={setContent}
              onUploadImage={handleUploadEditorImage}
              onUploadVideo={handleUploadEditorVideo}
              thumbnailSrc={thumbnailState?.existingUrl || thumbnailState?.previewUrl || null}
              onSelectThumbnail={handleSelectContentThumbnail}
              disabled={submitting}
              stickyToolbar
              onBusyChange={setEditorBusy}
              placeholder={
                isVideoWrite
                  ? '영상 설명을 입력해 주세요. (선택)'
                  : '내용을 입력하거나 이미지·동영상을 첨부해 주세요.'
              }
            />
          )}
        </div>

        {canUseBulletin ? (
          <div className="board-write-form__field board-write-form__field--bulletin-actions">
            {bulletinMode ? (
              <button
                type="button"
                className="church-news-detail__list-button board-write-form__bulletin-button"
                onClick={handleClearBulletinTemplate}
                disabled={submitting}
              >
                일반 글쓰기로 전환
              </button>
            ) : (
              <div className="board-write-form__bulletin-load">
                <button
                  type="button"
                  className="church-news-board__search-button board-write-form__bulletin-button"
                  onClick={() => handleLoadBulletinTemplate(SUNDAY_BULLETIN_TEMPLATE_V1)}
                  disabled={submitting}
                >
                  주보 서식 V1 불러오기
                </button>
                <button
                  type="button"
                  className="church-news-board__search-button board-write-form__bulletin-button"
                  onClick={() => handleLoadBulletinTemplate(SUNDAY_BULLETIN_TEMPLATE_V2)}
                  disabled={submitting}
                >
                  주보 서식 V2 불러오기
                </button>
              </div>
            )}
            <p className="board-write-form__bulletin-help">
              {bulletinMode
                ? '주보 내용을 수정한 뒤 등록하면 교회소식 게시글로 저장됩니다. 서식 안에서 V1/V2를 바꿀 수 있습니다.'
                : '일반 글은 제목과 내용만 작성하면 됩니다. 주일 주보가 필요할 때만 V1 또는 V2 서식을 불러오세요.'}
            </p>
          </div>
        ) : null}

        <div className="board-write-form__field">
          <BoardThumbnailField
            value={thumbnailState}
            onChange={handleThumbnailChange}
            disabled={submitting}
          />
        </div>

        <div className="board-write-form__field">
          <BoardAttachmentField
            items={attachments}
            onChange={handleAttachmentsChange}
            disabled={submitting}
          />
        </div>

        {error && (
          <p className="board-write-form__error" role="alert">
            {error}
          </p>
        )}

        {schedulePanelOpen ? (
          <div className="board-write-schedule" aria-label="예약 게시 설정">
            <h3 className="board-write-schedule__title">예약 게시</h3>

            <div className="board-write-schedule__fields">
              <div className="board-write-form__field">
                <label htmlFor="board-schedule-date" className="board-write-form__label">
                  게시 날짜
                </label>
                <input
                  id="board-schedule-date"
                  type="date"
                  className="board-write-form__input"
                  value={scheduleDate}
                  onChange={(event) => setScheduleDate(event.target.value)}
                  disabled={submitting}
                  min={getKoreaDateString()}
                />
              </div>

              <div className="board-write-form__field">
                <label htmlFor="board-schedule-time" className="board-write-form__label">
                  게시 시간
                </label>
                <input
                  id="board-schedule-time"
                  type="time"
                  className="board-write-form__input"
                  value={scheduleTime}
                  onChange={(event) => setScheduleTime(event.target.value)}
                  disabled={submitting}
                />
              </div>
            </div>

            {scheduleError ? (
              <p className="board-write-form__error" role="alert">
                {scheduleError}
              </p>
            ) : null}

            <div className="board-write-form__actions">
              <button
                type="button"
                className="church-news-detail__list-button board-write-form__cancel"
                onClick={handleCancelSchedulePanel}
                disabled={submitting}
              >
                예약 취소
              </button>
              <button
                type="button"
                className="church-news-board__search-button board-write-form__submit"
                onClick={handleConfirmSchedule}
                disabled={submitting}
              >
                예약 등록
              </button>
            </div>
          </div>
        ) : (
          <div className="board-write-form__actions">
            <button
              type="button"
              className="church-news-detail__list-button board-write-form__cancel"
              onClick={() => requestNavigation(listPath)}
              disabled={submitting}
            >
              취소
            </button>
            <div className="board-write-form__actions-right">
              <button
                type="button"
                className="church-news-detail__list-button board-write-form__schedule"
                onClick={handleOpenSchedulePanel}
                disabled={submitting}
              >
                예약 글쓰기
              </button>
              <button
                type="submit"
                className="church-news-board__search-button board-write-form__submit"
                disabled={submitting || editorBusy}
              >
                {isEdit ? '수정' : '등록'}
              </button>
            </div>
          </div>
        )}
      </form>

      {isLeaveModalOpen ? (
        <div className="member-management-modal" role="presentation">
          <div className="member-management-modal__dialog" role="dialog" aria-modal="true">
            <h2 className="member-management-modal__title">페이지 이동</h2>
            <p className="member-management-modal__message">
              작성 중인 내용이 있습니다.
              {'\n'}
              저장하지 않고 이동하시겠습니까?
            </p>
            <div className="member-management-modal__actions">
              <button
                type="button"
                className="member-management-modal__button member-management-modal__button--secondary"
                onClick={cancelLeave}
              >
                취소
              </button>
              <button
                type="button"
                className="member-management-modal__button member-management-modal__button--primary"
                onClick={confirmLeave}
              >
                확인
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default BoardPostWritePage

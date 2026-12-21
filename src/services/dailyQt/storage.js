import { supabase } from '@/lib/supabase'
import { DAILY_QT_MEDIA_BUCKET } from '@/data/dailyQt'
import { fetchDailyQtAccess } from '@/services/dailyQt/access'
import {
  getCachedSignedUrl,
  setCachedSignedUrl,
} from '@/services/dailyQt/cache'
import { validateBoardImageFile } from '@/utils/boardFileValidation'

const PERMISSION_DENIED = '권한이 없습니다.'
const SIGNED_URL_SECONDS = 60 * 60

function sanitizeFileName(name) {
  const raw = String(name || 'file').trim() || 'file'
  const lastDot = raw.lastIndexOf('.')
  const hasExt = lastDot > 0 && lastDot < raw.length - 1
  const base = hasExt ? raw.slice(0, lastDot) : raw
  const ext = hasExt ? raw.slice(lastDot + 1) : ''

  const safeBase = base
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '')

  const safeExt = ext.replace(/[^A-Za-z0-9]+/g, '').toLowerCase()
  const finalBase = safeBase || 'file'

  return safeExt ? `${finalBase}.${safeExt}` : finalBase
}

export function buildDailyQtStoragePath(postId, fileName) {
  const safeName = sanitizeFileName(fileName)
  const unique = `${Date.now()}-${crypto.randomUUID()}`
  return `posts/${postId}/${unique}-${safeName}`
}

export async function createDailyQtSignedUrl(path) {
  if (!path) {
    return null
  }

  const cached = getCachedSignedUrl(path)
  if (cached) {
    return cached
  }

  const { data, error } = await supabase.storage
    .from(DAILY_QT_MEDIA_BUCKET)
    .createSignedUrl(path, SIGNED_URL_SECONDS)

  if (error || !data?.signedUrl) {
    return null
  }

  setCachedSignedUrl(path, data.signedUrl)
  return data.signedUrl
}

export async function uploadDailyQtImage(postId, file) {
  const access = await fetchDailyQtAccess()
  if (!access.canWrite) {
    return { success: false, message: PERMISSION_DENIED }
  }

  const validation = validateBoardImageFile(file)
  if (!validation.success) {
    return validation
  }

  const path = buildDailyQtStoragePath(postId, file.name)
  const { error } = await supabase.storage.from(DAILY_QT_MEDIA_BUCKET).upload(path, file, {
    upsert: false,
    contentType: file.type || 'application/octet-stream',
  })

  if (error) {
    if (error.message?.includes('policy') || error.message?.includes('Permission')) {
      return { success: false, message: PERMISSION_DENIED }
    }

    return { success: false, message: error.message || '이미지 업로드에 실패했습니다.' }
  }

  const url = await createDailyQtSignedUrl(path)
  if (!url) {
    return { success: false, message: '이미지 주소를 만들지 못했습니다.' }
  }

  return { success: true, path, url }
}

export async function deleteDailyQtFiles(paths) {
  const access = await fetchDailyQtAccess()
  if (!access.canWrite) {
    return { success: false, message: PERMISSION_DENIED }
  }

  const validPaths = [...new Set((paths ?? []).filter(Boolean))]
  if (validPaths.length === 0) {
    return { success: true }
  }

  const { error } = await supabase.storage.from(DAILY_QT_MEDIA_BUCKET).remove(validPaths)

  if (error) {
    return { success: false, message: error.message }
  }

  return { success: true }
}

export async function dailyQtPathIsReferenced(path, exceptPostId = null) {
  if (!path) {
    return false
  }

  let query = supabase
    .from('daily_qt_posts')
    .select('id')
    .or(`thumbnail_path.eq.${path},content_image_paths.cs.{${path}}`)
    .limit(1)

  if (exceptPostId) {
    query = query.neq('id', exceptPostId)
  }

  const { data, error } = await query
  if (error) {
    return true
  }

  return (data ?? []).length > 0
}

export async function deleteUnusedDailyQtFiles(paths, exceptPostId = null) {
  const unused = []

  for (const path of paths ?? []) {
    const referenced = await dailyQtPathIsReferenced(path, exceptPostId)
    if (!referenced) {
      unused.push(path)
    }
  }

  return deleteDailyQtFiles(unused)
}

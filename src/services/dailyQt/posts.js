import { supabase } from '@/lib/supabase'
import { DAILY_QT_PAGE_SIZE } from '@/data/dailyQt'
import { fetchDailyQtAccess } from '@/services/dailyQt/access'
import {
  collectDailyQtMediaPaths,
  rewriteDailyQtHtmlPaths,
  sanitizeDailyQtHtml,
} from '@/utils/dailyQtHtml'
import { createDailyQtSignedUrl, deleteUnusedDailyQtFiles } from '@/services/dailyQt/storage'

const PERMISSION_DENIED = '권한이 없습니다.'

function missingSchema(error) {
  const message = String(error?.message ?? '')
  return (
    error?.code === 'PGRST205' ||
    error?.code === '42P01' ||
    /daily_qt_/i.test(message) ||
    /schema cache/i.test(message)
  )
}

function fail(error, fallback = '요청을 처리하지 못했습니다.') {
  if (missingSchema(error)) {
    return {
      success: false,
      message: '일일 큐티 데이터베이스가 아직 적용되지 않았습니다. Supabase SQL을 실행해 주세요.',
    }
  }

  return {
    success: false,
    message: error?.message || fallback,
  }
}

function escapeSearch(value) {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/%/g, '\\%')
    .replace(/_/g, '\\_')
    .replace(/"/g, '')
    .replace(/,/g, ' ')
    .trim()
}

export function mapDailyQtPost(row) {
  if (!row) {
    return null
  }

  return {
    id: row.id,
    title: row.title,
    content: row.content,
    thumbnailPath: row.thumbnail_path,
    contentImagePaths: Array.isArray(row.content_image_paths) ? row.content_image_paths : [],
    qtDate: row.qt_date,
    authorId: row.author_id,
    authorName: row.author_name || '회원',
    status: row.status,
    publishedAt: row.published_at,
    viewCount: Number(row.view_count ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

async function publishDue() {
  await supabase.rpc('publish_due_daily_qt_posts')
}

function visibleFilter(query) {
  return query
    .is('deleted_at', null)
    .eq('status', 'published')
    .lte('published_at', new Date().toISOString())
}

export async function fetchDailyQtFeaturedPost() {
  const access = await fetchDailyQtAccess()
  if (!access.canAccess) {
    return { success: false, message: PERMISSION_DENIED, post: null }
  }

  await publishDue()

  const { data, error } = await visibleFilter(
    supabase
      .from('daily_qt_posts')
      .select('*'),
  )
    .order('qt_date', { ascending: false })
    .order('published_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) {
    return { ...fail(error), post: null }
  }

  return { success: true, post: mapDailyQtPost(data) }
}

export async function fetchDailyQtPosts({
  page = 1,
  pageSize = DAILY_QT_PAGE_SIZE,
  query = '',
  searchField = 'title',
  date = '',
} = {}) {
  const access = await fetchDailyQtAccess()
  if (!access.canAccess) {
    return { success: false, message: PERMISSION_DENIED, posts: [], total: 0 }
  }

  await publishDue()

  const safePage = Math.max(1, Number(page) || 1)
  const safeSize = Math.max(1, Number(pageSize) || DAILY_QT_PAGE_SIZE)
  const from = (safePage - 1) * safeSize
  const to = from + safeSize - 1
  const keyword = escapeSearch(query)

  let request = visibleFilter(
    supabase
      .from('daily_qt_posts')
      .select('*', { count: 'exact' }),
  )

  if (date) {
    request = request.eq('qt_date', date)
  }

  if (keyword) {
    if (searchField === 'content') {
      request = request.ilike('content', `%${keyword}%`)
    } else if (searchField === 'all') {
      request = request.or(`title.ilike."%${keyword}%",content.ilike."%${keyword}%"`)
    } else {
      request = request.ilike('title', `%${keyword}%`)
    }
  }

  const { data, error, count } = await request
    .order('qt_date', { ascending: false })
    .order('published_at', { ascending: false })
    .range(from, to)

  if (error) {
    return { ...fail(error), posts: [], total: 0 }
  }

  return {
    success: true,
    posts: (data ?? []).map(mapDailyQtPost),
    total: count ?? 0,
  }
}

export async function fetchDailyQtDrafts() {
  const access = await fetchDailyQtAccess()
  if (!access.canReadDrafts) {
    return { success: true, posts: [] }
  }

  const { data, error } = await supabase
    .from('daily_qt_posts')
    .select('*')
    .is('deleted_at', null)
    .in('status', ['draft', 'scheduled'])
    .order('updated_at', { ascending: false })

  if (error) {
    return { ...fail(error), posts: [] }
  }

  return { success: true, posts: (data ?? []).map(mapDailyQtPost) }
}

export async function fetchDailyQtPost(postId) {
  const access = await fetchDailyQtAccess()
  if (!access.canAccess) {
    return { success: false, message: PERMISSION_DENIED, post: null }
  }

  await publishDue()

  const { data, error } = await supabase
    .from('daily_qt_posts')
    .select('*')
    .eq('id', postId)
    .is('deleted_at', null)
    .maybeSingle()

  if (error) {
    return { ...fail(error), post: null }
  }

  if (!data) {
    return { success: false, notFound: true, message: '게시글을 찾을 수 없습니다.', post: null }
  }

  const post = mapDailyQtPost(data)
  const visible =
    post.status === 'published' ||
    (post.status === 'scheduled' && post.publishedAt && new Date(post.publishedAt) <= new Date())

  if (!visible && !access.canReadDrafts) {
    return { success: false, message: PERMISSION_DENIED, post: null }
  }

  return { success: true, post }
}

export async function fetchDailyQtAdjacent(post) {
  if (!post?.id) {
    return { prev: null, next: null }
  }

  await publishDue()

  const { data } = await visibleFilter(
    supabase
      .from('daily_qt_posts')
      .select('id, title, qt_date, published_at'),
  )
    .order('qt_date', { ascending: false })
    .order('published_at', { ascending: false })

  const posts = data ?? []
  const index = posts.findIndex((item) => item.id === post.id)

  if (index === -1) {
    return { prev: null, next: null }
  }

  return {
    prev: posts[index + 1] ? mapDailyQtPost(posts[index + 1]) : null,
    next: posts[index - 1] ? mapDailyQtPost(posts[index - 1]) : null,
  }
}

export async function fetchDailyQtMonthPosts(year, month) {
  const access = await fetchDailyQtAccess()
  if (!access.canAccess) {
    return { success: false, message: PERMISSION_DENIED, posts: [] }
  }

  await publishDue()

  const start = `${year}-${String(month).padStart(2, '0')}-01`
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const end = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

  const { data, error } = await visibleFilter(
    supabase
      .from('daily_qt_posts')
      .select('id, title, qt_date, published_at'),
  )
    .gte('qt_date', start)
    .lte('qt_date', end)
    .order('published_at', { ascending: false })

  if (error) {
    return { ...fail(error), posts: [] }
  }

  return { success: true, posts: (data ?? []).map(mapDailyQtPost) }
}

export async function incrementDailyQtView(postId) {
  const { data, error } = await supabase.rpc('increment_daily_qt_view', {
    p_post_id: postId,
  })

  if (error) {
    return { success: false, message: error.message, viewCount: null }
  }

  return { success: true, viewCount: Number(data ?? 0) }
}

function normalizePayload(payload) {
  const content = rewriteDailyQtHtmlPaths(sanitizeDailyQtHtml(payload.content || ''))
  const contentImagePaths = collectDailyQtMediaPaths(content)

  return {
    title: String(payload.title || '').trim(),
    content,
    thumbnail_path: payload.thumbnailPath || null,
    content_image_paths: contentImagePaths,
    qt_date: payload.qtDate,
    status: payload.status,
    published_at: payload.publishedAt || null,
  }
}

export async function createDailyQtPost(payload) {
  const access = await fetchDailyQtAccess()
  if (!access.canWrite) {
    return { success: false, message: PERMISSION_DENIED }
  }

  const row = normalizePayload(payload)
  if (!row.title || !row.qt_date || !row.content) {
    return { success: false, message: '제목, 큐티 날짜, 본문을 입력해 주세요.' }
  }

  const { data, error } = await supabase
    .from('daily_qt_posts')
    .insert({
      id: payload.id,
      ...row,
    })
    .select('*')
    .single()

  if (error) {
    return fail(error, '게시글 등록에 실패했습니다.')
  }

  return { success: true, post: mapDailyQtPost(data) }
}

export async function updateDailyQtPost(postId, payload, previousPost = null) {
  const access = await fetchDailyQtAccess()
  if (!access.canWrite) {
    return { success: false, message: PERMISSION_DENIED }
  }

  const row = normalizePayload(payload)
  const { data, error } = await supabase
    .from('daily_qt_posts')
    .update(row)
    .eq('id', postId)
    .select('*')
    .single()

  if (error) {
    return fail(error, '게시글 수정에 실패했습니다.')
  }

  const previousPaths = [
    previousPost?.thumbnailPath,
    ...(previousPost?.contentImagePaths ?? []),
  ].filter(Boolean)
  const nextPaths = new Set([row.thumbnail_path, ...row.content_image_paths].filter(Boolean))
  const removed = previousPaths.filter((path) => !nextPaths.has(path))

  if (removed.length > 0) {
    await deleteUnusedDailyQtFiles(removed, postId)
  }

  return { success: true, post: mapDailyQtPost(data) }
}

export async function deleteDailyQtPost(post) {
  const access = await fetchDailyQtAccess()
  if (!access.canWrite) {
    return { success: false, message: PERMISSION_DENIED }
  }

  const { error } = await supabase
    .from('daily_qt_posts')
    .delete()
    .eq('id', post.id)

  if (error) {
    return fail(error, '게시글 삭제에 실패했습니다.')
  }

  const paths = [post.thumbnailPath, ...(post.contentImagePaths ?? [])].filter(Boolean)
  await deleteUnusedDailyQtFiles(paths)

  return { success: true }
}

export async function resolveDailyQtThumbnail(post, fallbackUrl) {
  if (!post?.thumbnailPath) {
    return fallbackUrl
  }

  return (await createDailyQtSignedUrl(post.thumbnailPath)) || fallbackUrl
}

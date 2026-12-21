export const DAILY_QT_PATH = '/daily-qt'
export const DAILY_QT_WRITE_PATH = '/daily-qt/write'
export const DAILY_QT_PAGE_SIZE = 10
export const DAILY_QT_PARTICIPANT_PREVIEW = 10
export const DAILY_QT_MEDIA_BUCKET = 'daily-qt-media'
export const DAILY_QT_MEDIA_PREFIX = 'qt-media:'

export const DAILY_QT_MENU_ITEM = {
  title: '일일 큐티',
  path: DAILY_QT_PATH,
  requiresDailyQtAccess: true,
}

export function dailyQtDetailPath(postId) {
  return `${DAILY_QT_PATH}/${postId}`
}

export function dailyQtEditPath(postId) {
  return `${DAILY_QT_PATH}/${postId}/edit`
}

export function dailyQtListPath({ page, query, date, searchField } = {}) {
  const params = new URLSearchParams()

  if (page && Number(page) > 1) {
    params.set('page', String(page))
  }

  if (query) {
    params.set('q', query)
  }

  if (searchField && searchField !== 'title') {
    params.set('field', searchField)
  }

  if (date) {
    params.set('date', date)
  }

  const search = params.toString()
  return search ? `${DAILY_QT_PATH}?${search}` : DAILY_QT_PATH
}

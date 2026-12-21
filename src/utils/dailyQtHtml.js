import DOMPurify from 'dompurify'
import { DAILY_QT_MEDIA_PREFIX } from '@/data/dailyQt'

const ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'blockquote',
  'ul',
  'ol',
  'li',
  'h1',
  'h2',
  'h3',
  'h4',
  'a',
  'img',
  'video',
  'span',
  'div',
  'hr',
  'pre',
  'code',
  'label',
  'input',
]

const ALLOWED_ATTR = [
  'href',
  'target',
  'rel',
  'src',
  'alt',
  'title',
  'width',
  'height',
  'style',
  'class',
  'data-align',
  'data-layout',
  'data-qt-path',
  'data-youtube-id',
  'data-book',
  'data-chapter',
  'data-verse',
  'data-indent',
  'data-type',
  'data-checked',
  'type',
  'checked',
  'disabled',
  'controls',
  'playsinline',
  'preload',
]

export function sanitizeDailyQtHtml(html) {
  if (!html) {
    return ''
  }

  return DOMPurify.sanitize(String(html), {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    ADD_ATTR: ['target'],
  })
}

export function isDailyQtHtmlEmpty(html) {
  if (!html) {
    return true
  }

  const value = String(html)
  const hasRealImage = /<img\b[^>]*\ssrc=["'][^"']+["']/i.test(value)
  const hasYoutube = /data-youtube-id=["'][A-Za-z0-9_-]{11}["']/i.test(value)
  const hasVideo = /<video\b[^>]*\ssrc=["'][^"']+["']/i.test(value)

  if (hasRealImage || hasYoutube || hasVideo) {
    return false
  }

  const text = value
    .replace(/<br\s*\/?>/gi, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, '')
    .trim()

  return text.length === 0
}

export const DAILY_QT_TEMPLATE_HTML = [
  '<h2>오늘의 말씀</h2>',
  '<p></p>',
  '<h2>성경 구절</h2>',
  '<blockquote class="daily-qt-scripture"><p></p></blockquote>',
  '<h2>말씀 묵상</h2>',
  '<p></p>',
  '<h2>오늘의 기도</h2>',
  '<p></p>',
  '<h2>실천 한 가지</h2>',
  '<p></p>',
].join('')

export function extractDailyQtTemplateHtml(html) {
  if (!html || typeof DOMParser === 'undefined') {
    return DAILY_QT_TEMPLATE_HTML
  }

  const doc = new DOMParser().parseFromString(String(html), 'text/html')
  const parts = []

  doc.body.childNodes.forEach((node) => {
    if (node.nodeType !== 1) {
      return
    }

    const tag = node.tagName.toLowerCase()
    if (/^h[1-4]$/.test(tag)) {
      const text = node.textContent?.trim()
      if (text) {
        parts.push(`<${tag}>${text}</${tag}><p></p>`)
      }
      return
    }

    if (tag === 'blockquote') {
      const scripture = node.classList?.contains('daily-qt-scripture')
      parts.push(
        scripture
          ? '<blockquote class="daily-qt-scripture"><p></p></blockquote>'
          : '<blockquote><p></p></blockquote>',
      )
      return
    }

    if (tag === 'hr') {
      parts.push('<hr>')
    }
  })

  return parts.length > 0 ? parts.join('') : DAILY_QT_TEMPLATE_HTML
}

export function plainTextFromDailyQtHtml(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

export function extractDailyQtMediaPath(src) {
  const value = String(src || '').trim()
  if (!value) {
    return null
  }

  if (value.startsWith(DAILY_QT_MEDIA_PREFIX)) {
    return value.slice(DAILY_QT_MEDIA_PREFIX.length)
  }

  const marker = '/daily-qt-media/'
  const index = value.indexOf(marker)
  if (index === -1) {
    return null
  }

  const raw = value.slice(index + marker.length).split('?')[0]
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

export function collectDailyQtMediaPaths(html) {
  const paths = new Set()
  const source = String(html || '')
  const pattern = /(?:src|data-qt-path)=["']([^"']+)["']/gi
  let match = pattern.exec(source)

  while (match) {
    const path = extractDailyQtMediaPath(match[1]) || (
      match[0].startsWith('data-qt-path') ? match[1] : null
    )
    if (path) {
      paths.add(path)
    }
    match = pattern.exec(source)
  }

  return [...paths]
}

export function rewriteDailyQtHtmlPaths(html) {
  return String(html || '').replace(
    /<img\b([^>]*?)>/gi,
    (full, attrs) => {
      const srcMatch = attrs.match(/\ssrc=["']([^"']+)["']/i)
      const pathMatch = attrs.match(/\sdata-qt-path=["']([^"']+)["']/i)
      const path = pathMatch?.[1] || extractDailyQtMediaPath(srcMatch?.[1])

      if (!path) {
        return full
      }

      let nextAttrs = attrs
      if (srcMatch) {
        nextAttrs = nextAttrs.replace(srcMatch[0], ` src="${DAILY_QT_MEDIA_PREFIX}${path}"`)
      } else {
        nextAttrs += ` src="${DAILY_QT_MEDIA_PREFIX}${path}"`
      }

      if (!pathMatch) {
        nextAttrs += ` data-qt-path="${path}"`
      }

      return `<img${nextAttrs}>`
    },
  )
}

export async function hydrateDailyQtHtml(html, resolveUrl) {
  const sanitized = sanitizeDailyQtHtml(html)
  const paths = collectDailyQtMediaPaths(sanitized)
  const urls = {}

  await Promise.all(paths.map(async (path) => {
    urls[path] = await resolveUrl(path)
  }))

  return sanitized.replace(
    /<img\b([^>]*?)>/gi,
    (full, attrs) => {
      const srcMatch = attrs.match(/\ssrc=["']([^"']+)["']/i)
      const pathMatch = attrs.match(/\sdata-qt-path=["']([^"']+)["']/i)
      const path = pathMatch?.[1] || extractDailyQtMediaPath(srcMatch?.[1])
      const url = path ? urls[path] : null

      if (!url) {
        return full
      }

      if (srcMatch) {
        return `<img${attrs.replace(srcMatch[0], ` src="${url}"`)}>`
      }

      return `<img${attrs} src="${url}">`
    },
  )
}

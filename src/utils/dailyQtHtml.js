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
  'data-reference',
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

export const DAILY_QT_TEMPLATE_SECTION_TYPES = [
  { value: 'heading', label: '제목' },
  { value: 'scripture', label: '성경 구절' },
  { value: 'quote', label: '인용문' },
  { value: 'paragraph', label: '빈 문단' },
  { value: 'divider', label: '구분선' },
]

export const DEFAULT_DAILY_QT_TEMPLATE_SECTIONS = [
  { id: 'word', type: 'heading', title: '오늘의 말씀' },
  { id: 'scripture', type: 'scripture', title: '성경 구절' },
  { id: 'meditation', type: 'heading', title: '말씀 묵상' },
  { id: 'prayer', type: 'heading', title: '오늘의 기도' },
  { id: 'practice', type: 'heading', title: '실천 한 가지' },
]

function escapeDailyQtTemplateText(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function createDailyQtTemplateSection(type = 'heading') {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    title: type === 'scripture' ? '성경 구절' : type === 'heading' ? '새 항목' : '',
  }
}

export function normalizeDailyQtTemplateSections(sections) {
  if (!Array.isArray(sections)) {
    return DEFAULT_DAILY_QT_TEMPLATE_SECTIONS.map((section) => ({ ...section }))
  }

  const allowed = new Set(DAILY_QT_TEMPLATE_SECTION_TYPES.map((item) => item.value))
  const next = sections
    .filter((section) => section && allowed.has(section.type))
    .map((section, index) => ({
      id: String(section.id || `section-${index}`),
      type: section.type,
      title: String(section.title || '').slice(0, 80),
    }))

  return next.length > 0
    ? next
    : DEFAULT_DAILY_QT_TEMPLATE_SECTIONS.map((section) => ({ ...section }))
}

export function buildDailyQtTemplateHtml(sections) {
  const parts = []

  normalizeDailyQtTemplateSections(sections).forEach((section) => {
    const title = escapeDailyQtTemplateText(section.title.trim())

    if (section.type === 'heading') {
      if (!title) {
        return
      }
      parts.push(`<h2>${title}</h2>`, '<p></p>')
      return
    }

    if (section.type === 'scripture') {
      parts.push(`<h2>${title || '성경 구절'}</h2>`)
      parts.push('<blockquote class="daily-qt-scripture"><p></p></blockquote>')
      return
    }

    if (section.type === 'quote') {
      parts.push('<blockquote><p></p></blockquote>')
      return
    }

    if (section.type === 'paragraph') {
      parts.push('<p></p>')
      return
    }

    if (section.type === 'divider') {
      parts.push('<hr>')
    }
  })

  return parts.join('')
}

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

const DAILY_QT_TEMPLATE_HEADINGS = new Set([
  '오늘의 말씀',
  '성경 구절',
  '말씀 묵상',
  '오늘의 기도',
  '실천 한 가지',
])

function dailyQtNodeText(node) {
  if (!node) {
    return ''
  }

  if (node.nodeType === 3) {
    return node.textContent || ''
  }

  if (node.nodeType !== 1) {
    return ''
  }

  const tag = node.tagName.toLowerCase()
  if (tag === 'img' || tag === 'video' || tag === 'script' || tag === 'style') {
    return ''
  }

  if (tag === 'br') {
    return ' '
  }

  return [...node.childNodes].map((child) => dailyQtNodeText(child)).join('')
}

function dailyQtSectionText(nodes) {
  return nodes
    .map((node) => dailyQtNodeText(node).replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Preview text for the latest post. Template headings stay out of the excerpt. */
export function getDailyQtExcerpt(html) {
  if (!html || typeof DOMParser === 'undefined') {
    return ''
  }

  const doc = new DOMParser().parseFromString(String(html), 'text/html')
  const sections = []
  let current = { title: '', nodes: [] }

  ;[...doc.body.children].forEach((node) => {
    if (/^H[1-4]$/.test(node.tagName)) {
      sections.push(current)
      current = { title: (node.textContent || '').replace(/\s+/g, ' ').trim(), nodes: [] }
      return
    }
    current.nodes.push(node)
  })
  sections.push(current)

  const sectionText = (title) => sections
    .filter((section) => section.title === title)
    .map((section) => dailyQtSectionText(section.nodes))
    .find(Boolean) || ''

  const preferred = sectionText('오늘의 말씀')
    || sectionText('말씀 묵상')
    || sectionText('성경 구절')

  if (preferred) {
    return preferred
  }

  const other = sections
    .filter((section) => !DAILY_QT_TEMPLATE_HEADINGS.has(section.title))
    .map((section) => dailyQtSectionText(section.nodes))
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()

  return other
}

/** New meditation posts preview the meditation body. Older QT posts keep the previous excerpt. */
export function getDailyMeditationExcerpt(post) {
  if (String(post?.scriptureText || '').trim()) {
    return plainTextFromDailyQtHtml(post?.content)
  }

  return getDailyQtExcerpt(post?.content)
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

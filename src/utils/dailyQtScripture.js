import { getBibleBook } from '@/data/bibleBooks'

const POSITIVE_INTEGER = /^[1-9]\d*$/
const VERSE_PATTERN = /^([1-9]\d*)(?:\s*[-~]\s*([1-9]\d*))?$/

export function normalizeVerseInput(value) {
  const raw = String(value || '').trim()
  const match = raw.match(VERSE_PATTERN)
  if (!match) {
    return null
  }

  const start = Number(match[1])
  if (!match[2]) {
    return String(start)
  }

  const end = Number(match[2])
  if (end <= start) {
    return null
  }

  return `${start}-${end}`
}

export function formatScriptureReference({ book, chapter, verse }) {
  const unit = book === '시편' ? '편' : '장'
  return `${book} ${chapter}${unit} ${verse}절`
}

export function validateScriptureInput(input) {
  const book = String(input?.book || '').trim()
  const chapterRaw = String(input?.chapter || '').trim()
  const verseRaw = String(input?.verse || '').trim()
  const text = String(input?.text || '').replace(/\r\n/g, '\n')
  const errors = {}
  const selected = getBibleBook(book)

  if (!selected) {
    errors.book = '성경을 선택해 주세요.'
  }

  if (!chapterRaw) {
    errors.chapter = '장을 입력해 주세요.'
  } else if (!POSITIVE_INTEGER.test(chapterRaw)) {
    errors.chapter = '장은 1 이상의 정수만 입력할 수 있습니다.'
  } else if (selected && Number(chapterRaw) > selected.chapters) {
    errors.chapter = `${selected.name}의 최대 ${selected.name === '시편' ? '편' : '장'}은 ${selected.chapters}입니다.`
  }

  const verse = normalizeVerseInput(verseRaw)
  if (!verseRaw) {
    errors.verse = '절을 입력해 주세요.'
  } else if (!verse) {
    errors.verse = '절은 1 이상의 숫자 또는 1-5처럼 앞 절이 더 작은 범위만 입력할 수 있습니다.'
  }

  if (!text.trim()) {
    errors.text = '성경 본문을 입력해 주세요.'
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors, value: null }
  }

  const chapter = String(Number(chapterRaw))
  return {
    ok: true,
    errors: {},
    value: {
      book: selected.name,
      chapter,
      verse,
      text: text.replace(/^\n+|\n+$/g, ''),
      reference: formatScriptureReference({ book: selected.name, chapter, verse }),
    },
  }
}

function scriptureText(node) {
  return String(node?.textContent || '').replace(/\s+/g, ' ').trim()
}

function isScriptureHeading(node) {
  return node?.type?.name === 'heading' && scriptureText(node) === '성경 구절'
}

export function findQtScriptureSlots(doc) {
  const slots = []
  doc.descendants((node, pos) => {
    if (node.type.name === 'qtScripture') {
      slots.push({ pos, node, empty: scriptureText(node).length === 0 })
    }
  })
  return slots
}

export function hasFilledQtScripture(doc) {
  return findQtScriptureSlots(doc).some((slot) => !slot.empty)
}

function scriptureContent(schema, text) {
  const nodes = []
  String(text || '').split('\n').forEach((line, index) => {
    if (index > 0) {
      nodes.push(schema.nodes.hardBreak.create())
    }
    if (line) {
      nodes.push(schema.text(line))
    }
  })
  return schema.nodes.paragraph.create(null, nodes)
}

export function placeQtScripture(editor, payload, mode = 'fill') {
  if (!editor || !payload?.reference || !payload?.text) {
    return false
  }

  const { state } = editor
  const schema = state.schema
  if (!schema.nodes.qtScripture) {
    return false
  }

  const node = schema.nodes.qtScripture.create(
    {
      book: payload.book,
      chapter: payload.chapter,
      verse: payload.verse,
      reference: payload.reference,
    },
    [scriptureContent(schema, payload.text)],
  )

  const slots = findQtScriptureSlots(state.doc)
  const empty = slots.find((slot) => slot.empty)
  const filled = slots.filter((slot) => !slot.empty)
  let tr = state.tr

  if (mode === 'replace' && filled.length > 0) {
    const target = filled[0]
    tr = tr.replaceWith(target.pos, target.pos + target.node.nodeSize, node)
  } else if (mode === 'append' && slots.length > 0) {
    const last = slots[slots.length - 1]
    tr = tr.insert(last.pos + last.node.nodeSize, node)
  } else if (empty) {
    tr = tr.replaceWith(empty.pos, empty.pos + empty.node.nodeSize, node)
  } else {
    let headingPos = null
    let headingSize = 0
    state.doc.forEach((child, offset) => {
      if (headingPos == null && isScriptureHeading(child)) {
        headingPos = offset
        headingSize = child.nodeSize
      }
    })

    if (headingPos != null) {
      const insertAt = headingPos + headingSize
      const next = state.doc.nodeAt(insertAt)
      if (next?.type.name === 'blockquote' && scriptureText(next).length === 0) {
        tr = tr.replaceWith(insertAt, insertAt + next.nodeSize, node)
      } else {
        tr = tr.insert(insertAt, node)
      }
    } else {
      tr = tr.replaceSelectionWith(node)
    }
  }

  if (!tr.docChanged) {
    return false
  }

  editor.view.dispatch(tr.scrollIntoView())
  return editor.getHTML().includes(payload.reference) && editor.getText().includes(payload.text.split('\n')[0])
}

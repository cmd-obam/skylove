import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  ALLEY_FINALE_ID,
  ALLEY_FINALE_POLE,
  ALLEY_FRAME,
  ALLEY_PANEL_COUNT,
  ALLEY_PATTERNS,
  ALLEY_RUN_LENGTH,
  ALLEY_STREET_IDS,
  ALLEY_STREET_POLE,
  alleyOrderForSeed,
  alleyPolesFor,
  alleyScreenRun,
  alleyStripLayout,
  beginAlleyBackground,
  resetAlleyBackgroundChoice,
} from '../src/games/giftThief/background.js'

function pngSize(path) {
  const header = readFileSync(path).subarray(0, 24)
  assert.equal(header.toString('ascii', 12, 16), 'IHDR')
  return { w: header.readUInt32BE(16), h: header.readUInt32BE(20) }
}

test('배경 파일은 잘리지 않은 동일 규격이고 조합 8장 뒤에 555가 온다', () => {
  const files = ['111.png', '222.png', '333.png', '444.png', '555.png'].map((name) => pngSize(new URL(`../src/games/giftThief/${name}`, import.meta.url)))
  for (const size of files) {
    assert.deepEqual(size, ALLEY_FRAME)
  }
  assert.equal(ALLEY_FRAME.w, 2172)
  assert.equal(ALLEY_FRAME.h, 724)
  assert.equal(ALLEY_PANEL_COUNT, ALLEY_RUN_LENGTH + 1)
  assert.equal(ALLEY_FINALE_POLE.right, ALLEY_FRAME.w)
  assert.ok(ALLEY_PATTERNS.length >= 8)

  const seen = new Set()
  for (const pattern of ALLEY_PATTERNS) {
    assert.equal(pattern.length, ALLEY_RUN_LENGTH)
    assert.equal(pattern.includes(ALLEY_FINALE_ID), false)
    const counts = {}
    pattern.forEach((id, index) => {
      assert.ok(ALLEY_STREET_IDS.includes(id))
      assert.notEqual(id, pattern[index - 1])
      counts[id] = (counts[id] || 0) + 1
    })
    for (const id of ALLEY_STREET_IDS) {
      assert.equal(counts[id], 2)
    }
    seen.add(pattern.join(','))
    const order = [...pattern, ALLEY_FINALE_ID]
    assert.equal(order.at(-1), ALLEY_FINALE_ID)
    assert.equal(alleyPolesFor(order).at(-1).right, ALLEY_FRAME.w)
  }
  assert.equal(seen.size, ALLEY_PATTERNS.length)
})

test('게임을 시작할 때마다 다른 111~444 조합 뒤에 555가 붙는다', () => {
  const first = alleyOrderForSeed(0)
  const second = alleyOrderForSeed(1)
  assert.deepEqual(alleyOrderForSeed(0), first)
  assert.notDeepEqual(first.slice(0, ALLEY_RUN_LENGTH), second.slice(0, ALLEY_RUN_LENGTH))
  assert.equal(first.at(-1), ALLEY_FINALE_ID)
  assert.equal(second.at(-1), ALLEY_FINALE_ID)

  resetAlleyBackgroundChoice()
  const started = beginAlleyBackground(0)
  const repeatedSlot = beginAlleyBackground(ALLEY_PATTERNS.length)
  assert.deepEqual(started, alleyOrderForSeed(0))
  assert.notDeepEqual(repeatedSlot.slice(0, ALLEY_RUN_LENGTH), started.slice(0, ALLEY_RUN_LENGTH))
  assert.equal(repeatedSlot.at(-1), ALLEY_FINALE_ID)
  assert.deepEqual(beginAlleyBackground(0), started)
})

test('다음 그림의 왼쪽 전봇대가 이전 그림의 오른쪽 전봇대와 같은 좌표에 겹친다', () => {
  const order = alleyOrderForSeed(0)
  const poles = alleyPolesFor(order)
  const layout = alleyStripLayout(ALLEY_FRAME, poles)
  const streetAdvance = ALLEY_STREET_POLE.right - ALLEY_STREET_POLE.left
  assert.equal(layout.placements.length, ALLEY_PANEL_COUNT)
  assert.equal(layout.loopWidth, streetAdvance * ALLEY_RUN_LENGTH + (ALLEY_FINALE_POLE.right - ALLEY_FINALE_POLE.left))

  layout.placements.forEach((panel, index) => {
    const pole = poles[index]
    assert.equal(panel.sy, 0)
    assert.equal(panel.sh, ALLEY_FRAME.h)
    assert.equal(panel.sx, pole.left)
    assert.equal(panel.poleLeft, pole.left)
    assert.equal(panel.poleRight, pole.right)
    assert.equal(panel.sw, ALLEY_FRAME.w - pole.left)
    const next = layout.placements[index + 1]
    const nextStart = next ? next.dx : layout.loopWidth
    assert.equal(panel.dx + panel.advance, nextStart)
    assert.equal(panel.dx + (panel.poleRight - panel.sx), nextStart)
  })
  assert.equal(layout.placements[1].dx, streetAdvance)
  assert.equal(layout.placements.at(-1).sx, ALLEY_FINALE_POLE.left)
  assert.equal(layout.placements.at(-1).poleRight, ALLEY_FRAME.w)
})

test('화면 높이가 바뀌어도 전봇대 이음은 빈칸 없이 같은 높이에 놓인다', () => {
  const layout = alleyStripLayout()
  const heights = [320, 390, 420, 682, 700, 724, 800, 844, 1080, 1170, 1440]
  for (const height of heights) {
    const sample = alleyScreenRun(height, 0)
    assert.equal(sample.height, height)
    assert.equal(sample.scale, height / ALLEY_FRAME.h)
    assert.equal(sample.loop, sample.rects.reduce((sum, rect) => sum + rect.w, 0))
    const aspectError = Math.abs(sample.loop / sample.height - layout.loopWidth / ALLEY_FRAME.h)
    assert.ok(aspectError < 1 / height)

    const scrolls = [0, 0.4, 12.75, sample.loop - 0.2, sample.loop, sample.loop * 9 + 33.5, -18.2]
    for (const scroll of scrolls) {
      const run = alleyScreenRun(height, scroll)
      assert.equal(run.loop, sample.loop)
      assert.equal(run.height, sample.height)
      run.rects.forEach((rect, index) => {
        assert.equal(rect.y, 0)
        assert.equal(rect.h, run.height)
        assert.equal(Number.isInteger(rect.x), true)
        assert.equal(Number.isInteger(rect.w), true)
        const nextX = run.rects[index + 1]?.x ?? run.next
        assert.equal(rect.end, nextX)
        assert.equal(rect.end - rect.x, rect.w)
      })
      assert.equal(run.next, run.rects[0].x + run.loop)
      assert.equal(run.shift, ((Math.round(scroll) % run.loop) + run.loop) % run.loop)
    }
  }
})

test('배경 반복 위치는 한 픽셀씩만 이동하고 루프에서 같은 자리로 돌아온다', () => {
  const runAt = (scroll) => alleyScreenRun(844, scroll)
  const first = runAt(0)
  assert.deepEqual(runAt(first.loop).rects, first.rects)
  assert.deepEqual(runAt(first.loop * 4).rects, first.rects)

  for (let scroll = 0; scroll < first.loop; scroll += 37) {
    const current = runAt(scroll)
    const next = runAt(scroll + 1)
    assert.equal(current.rects[0].x - next.rects[0].x, 1)
  }
})

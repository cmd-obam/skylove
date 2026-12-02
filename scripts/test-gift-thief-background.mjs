import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { ALLEY_FRAME, ALLEY_PANEL_COUNT, alleyScreenRun, alleyStripLayout } from '../src/games/giftThief/background.js'

function pngSize(path) {
  const header = readFileSync(path).subarray(0, 24)
  assert.equal(header.toString('ascii', 12, 16), 'IHDR')
  return { w: header.readUInt32BE(16), h: header.readUInt32BE(20) }
}

test('배경 파일은 잘리지 않은 동일 규격이다', () => {
  const first = pngSize(new URL('../src/games/giftThief/11.png', import.meta.url))
  const second = pngSize(new URL('../src/games/giftThief/22.png', import.meta.url))
  assert.deepEqual(first, ALLEY_FRAME)
  assert.deepEqual(second, ALLEY_FRAME)
  assert.equal(ALLEY_FRAME.w, 2172)
  assert.equal(ALLEY_FRAME.h, 724)
  assert.equal(ALLEY_FRAME.w / ALLEY_FRAME.h, 3)
})

test('배경 조각은 원본 전체를 같은 높이와 같은 Y로 빈칸 없이 맞붙인다', () => {
  const layout = alleyStripLayout()
  assert.equal(layout.placements.length, ALLEY_PANEL_COUNT)
  assert.equal(layout.loopWidth, ALLEY_FRAME.w * ALLEY_PANEL_COUNT)

  layout.placements.forEach((panel, index) => {
    assert.equal(panel.sx, 0)
    assert.equal(panel.sy, 0)
    assert.equal(panel.sw, ALLEY_FRAME.w)
    assert.equal(panel.sh, ALLEY_FRAME.h)
    assert.equal(panel.dx, index * ALLEY_FRAME.w)
  })

  const heights = [320, 390, 420, 682, 700, 724, 800, 844, 1080, 1170, 1440]
  for (const height of heights) {
    const sample = alleyScreenRun(height, 0)
    assert.equal(sample.height, height)
    assert.equal(sample.scale, height / ALLEY_FRAME.h)
    assert.equal(sample.tileWidth ?? sample.rects[0].w, Math.round(ALLEY_FRAME.w * sample.scale))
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
        assert.equal(rect.w, sample.rects[0].w)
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

test('한 장으로 그릴 때의 경계가 패널 경계와 같은 픽셀이다', () => {
  const layout = alleyStripLayout()
  for (const height of [390, 682, 844, 1080]) {
    const run = alleyScreenRun(height, 120.4)
    const srcPerDest = layout.loopWidth / run.loop
    layout.placements.forEach((panel, index) => {
      const mapped = Math.round(panel.dx / srcPerDest) - run.shift
      assert.equal(mapped, run.rects[index].x)
    })
    assert.equal(run.rects[0].w, run.rects[1].w)
    assert.equal(run.rects[0].y, run.rects[1].y)
    assert.equal(run.rects[0].h, run.rects[1].h)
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

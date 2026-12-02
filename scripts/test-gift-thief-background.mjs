import assert from 'node:assert/strict'
import test from 'node:test'
import { ALLEY_FRAME, ALLEY_OVERLAP, ALLEY_PANELS, alleyScreenRun, alleyStripLayout } from '../src/games/giftThief/background.js'

test('배경 조각은 한 픽셀만 겹치고 빈칸 없이 반복된다', () => {
  const layout = alleyStripLayout()
  assert.equal(ALLEY_PANELS.length, 2)
  assert.deepEqual(ALLEY_PANELS, [
    { sx: 0, ex: 2092 },
    { sx: 0, ex: 2092 },
  ])
  assert.equal(layout.overlap, ALLEY_OVERLAP)
  assert.equal(layout.overlap, 1)
  assert.ok(layout.loopWidth > ALLEY_FRAME.w)

  layout.placements.forEach((panel, index) => {
    assert.ok(panel.sx >= 0)
    assert.ok(panel.sx + panel.sw <= ALLEY_FRAME.w)
    assert.equal(panel.sw, ALLEY_PANELS[index].ex - ALLEY_PANELS[index].sx)
    assert.ok(panel.sw > 1000)
    const next = layout.placements[index + 1]
    if (!next) {
      return
    }
    assert.equal(panel.dx + panel.sw - next.dx, layout.overlap)
  })

  const last = layout.placements[layout.placements.length - 1]
  assert.equal(last.dx + last.sw - layout.overlap, layout.loopWidth)
  assert.equal(layout.placements[0].dx, 0)

  const period = layout.loopWidth
  const phases = [0, 10.5, period - 0.25, period, period + 80, period * 12 + 3]
  for (const scroll of phases) {
    const shift = ((scroll % period) + period) % period
    assert.ok(shift >= 0 && shift < period)
    assert.equal(((scroll + period) % period + period) % period, shift)
  }
})

test('화면 높이와 스크롤이 바뀌어도 배경 조각 사이에 빈칸이 없다', () => {
  const heights = [390, 420, 700, 800, 844, 1080]
  for (const height of heights) {
    const sample = alleyScreenRun(height, 0)
    const scrolls = [0, 0.4, 12.75, sample.loop - 0.2, sample.loop, sample.loop * 9 + 33.5]
    for (const scroll of scrolls) {
      const run = alleyScreenRun(height, scroll)
      assert.equal(run.loop, sample.loop)
      assert.ok(run.loop > height)
      run.rects.forEach((rect, index) => {
        const next = run.rects[index + 1]
        const nextX = next ? next.x : run.next
        assert.equal(rect.end - nextX, 1)
        assert.ok(rect.w > 1)
        assert.ok(nextX > rect.x)
      })
      assert.equal(run.next, run.rects[0].x + run.loop)
    }
  }
})

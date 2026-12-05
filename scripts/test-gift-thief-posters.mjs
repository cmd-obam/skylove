import assert from 'node:assert/strict'
import test from 'node:test'
import { CHURCH_POSTER, churchPostersBetween } from '../src/games/giftThief/churchPosters.js'

function clusters(posters) {
  const groups = []
  for (const poster of posters) {
    const last = groups[groups.length - 1]
    if (!last || poster.x - (last[last.length - 1].x + last[last.length - 1].w) > 8) {
      groups.push([poster])
    } else {
      last.push(poster)
    }
  }
  return groups
}

test('교회 포스터는 같은 시드에서 같은 위치에 한두 장씩 놓인다', () => {
  const first = churchPostersBetween(42, 0, 500)
  const again = churchPostersBetween(42, 0, 500)
  assert.deepEqual(again, first)
  assert.ok(first.length >= 8 && first.length <= 24)
  assert.ok(first.every((poster) => poster.x >= 34))
  assert.ok(first.every((poster) => poster.y >= CHURCH_POSTER.roadTop && poster.y <= CHURCH_POSTER.roadTop + CHURCH_POSTER.lift))
  assert.ok(first.every((poster) => Math.abs(poster.h / poster.w - 1672 / 941) < 0.001))

  const groups = clusters(first)
  assert.ok(groups.every((group) => group.length === 1 || group.length === 2))
  assert.ok(groups.some((group) => group.length === 1))
  assert.ok(groups.some((group) => group.length === 2))

  for (const group of groups) {
    if (group.length === 2) {
      assert.equal(group[0].y, group[1].y)
      assert.ok(group[1].x >= group[0].x + group[0].w)
    }
  }

  for (let index = 1; index < first.length; index += 1) {
    assert.ok(first[index].x >= first[index - 1].x + first[index - 1].w - 0.001)
  }
})

test('화면 밖 구간을 잘라도 포스터 위치는 바뀌지 않는다', () => {
  const whole = churchPostersBetween(7, 0, 300)
  const slice = churchPostersBetween(7, 80, 160)
  assert.deepEqual(
    slice,
    whole.filter((poster) => poster.x + poster.w >= 80 && poster.x <= 160),
  )
  assert.deepEqual(churchPostersBetween(Number.NaN, 0, 100), [])
})

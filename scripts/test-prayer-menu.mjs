import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  EVENT_MENU_ENABLED,
  EVENT_MENU_ITEM,
  GIFT_THIEF_PATH,
  THANKSGIVING_GAME_PATH,
  THANKSGIVING_GAME_SUPER_ADMIN_ONLY,
} from '../src/data/eventMenu.js'
import { filterVisibleMenuItems } from '../src/data/menuVisibility.js'
import { PRAYER_MENU_ITEM } from '../src/data/prayerMenu.js'

const items = [
  { title: '새가족 안내', path: '/new-family', children: [{ title: '새가족 안내', path: '/new-family' }] },
  PRAYER_MENU_ITEM,
  ...(EVENT_MENU_ENABLED ? [EVENT_MENU_ITEM] : []),
]

function titlesFor(viewer) {
  return filterVisibleMenuItems(items, {
    ...viewer,
    superAdminGate: THANKSGIVING_GAME_SUPER_ADMIN_ONLY,
  }).map((item) => ({
    title: item.title,
    children: (item.children ?? []).map((child) => child.title),
  }))
}

test('추수게임은 최고관리자만, 나도 산타크로스가 되어는 로그인한 회원에게 연다', () => {
  assert.equal(THANKSGIVING_GAME_SUPER_ADMIN_ONLY, true)
  assert.equal(EVENT_MENU_ITEM.requiresSuperAdmin, undefined)
  assert.equal(EVENT_MENU_ITEM.path, THANKSGIVING_GAME_PATH)
  assert.equal(THANKSGIVING_GAME_PATH, '/thanksgiving-game')
  assert.equal(GIFT_THIEF_PATH, '/gift-thief')
  assert.equal(EVENT_MENU_ENABLED, true)
  assert.deepEqual(
    EVENT_MENU_ITEM.children.map((child) => ({
      title: child.title,
      path: child.path,
      requiresSuperAdmin: child.requiresSuperAdmin,
      requiresGiftThief: child.requiresGiftThief,
    })),
    [
      { title: '추수게임', path: '/thanksgiving-game', requiresSuperAdmin: true, requiresGiftThief: undefined },
      { title: '나도 산타크로스가 되어 랭킹', path: '/gift-thief', requiresSuperAdmin: undefined, requiresGiftThief: true },
    ],
  )

  const appSource = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
  const rolesSource = readFileSync(new URL('../src/services/auth/roles.js', import.meta.url), 'utf8')
  assert.match(appSource, /<SuperAdminRoute>\s*<ThanksgivingGame \/>\s*<\/SuperAdminRoute>/)
  assert.match(appSource, /<GiftThiefRoute>\s*<GiftThiefTest \/>\s*<\/GiftThiefRoute>/)
  assert.match(rolesSource, /export function canPlayGiftThief\(profile\)/)
  assert.match(rolesSource, /export function canPlayGiftThief\(profile\) \{\r?\n  return Boolean\(profile\)/)
})

test('중보기도 메뉴는 로그인 회원에게만 보인다', () => {
  assert.equal(PRAYER_MENU_ITEM.requiresAuth, true)
  assert.equal(PRAYER_MENU_ITEM.path, '/prayer')
  assert.deepEqual(
    PRAYER_MENU_ITEM.children.map((child) => child.title),
    ['중보기도'],
  )
})

test('비회원에게는 중보기도와 이벤트가 보이지 않는다', () => {
  assert.deepEqual(titlesFor({ isLoggedIn: false, isSuperAdmin: false }), [
    { title: '새가족 안내', children: ['새가족 안내'] },
  ])
})

test('일반 회원에게는 중보기도만 보이고 이벤트는 없다', () => {
  assert.deepEqual(titlesFor({ isLoggedIn: true, isSuperAdmin: false, canPlayGiftThief: false }), [
    { title: '새가족 안내', children: ['새가족 안내'] },
    { title: '중보기도', children: ['중보기도'] },
  ])
})

test('로그인한 회원은 나도 산타크로스가 되어를 본다', () => {
  assert.deepEqual(titlesFor({ isLoggedIn: true, isSuperAdmin: false, canPlayGiftThief: true }), [
    { title: '새가족 안내', children: ['새가족 안내'] },
    { title: '중보기도', children: ['중보기도'] },
    { title: '이벤트', children: ['나도 산타크로스가 되어 랭킹'] },
  ])
})

test('최고관리자는 중보기도와 이벤트 하위 메뉴를 모두 본다', () => {
  assert.deepEqual(titlesFor({ isLoggedIn: true, isSuperAdmin: true, canPlayGiftThief: true }), [
    { title: '새가족 안내', children: ['새가족 안내'] },
    { title: '중보기도', children: ['중보기도'] },
    { title: '이벤트', children: ['추수게임', '나도 산타크로스가 되어 랭킹'] },
  ])
})

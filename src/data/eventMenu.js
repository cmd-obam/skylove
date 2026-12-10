import { GIFT_THIEF_TITLE } from './giftThiefPromo.js'

/**
 * Event menu.
 * Set EVENT_MENU_ENABLED to false to hide the Event nav item.
 * Pages and stored game data stay in place.
 * Thanksgiving stays super_admin only while THANKSGIVING_GAME_SUPER_ADMIN_ONLY
 * is true. Gift thief is open to super_admin, admin, and senior_pastor.
 */
export const EVENT_MENU_ENABLED = true

/** Restrict the thanksgiving menu entry and route to super_admin. */
export const THANKSGIVING_GAME_SUPER_ADMIN_ONLY = true

export const THANKSGIVING_GAME_PATH = '/thanksgiving-game'
export const GIFT_THIEF_PATH = '/gift-thief'

export const EVENT_MENU_ITEM = {
  title: '이벤트',
  path: THANKSGIVING_GAME_PATH,
  children: [
    {
      title: '추수게임',
      path: THANKSGIVING_GAME_PATH,
      requiresSuperAdmin: true,
    },
    {
      title: GIFT_THIEF_TITLE,
      path: GIFT_THIEF_PATH,
      requiresGiftThief: true,
    },
  ],
}

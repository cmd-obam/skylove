/**
 * Event menu.
 * Set EVENT_MENU_ENABLED to false to hide the Event nav item.
 * Pages and stored game data stay in place.
 * While SUPER_ADMIN_ONLY is true, only super_admin (not admin) can see the
 * menu or open an event page. Guests and members are turned away by the route.
 */
export const EVENT_MENU_ENABLED = true

/** Restrict every event menu entry and event route to super_admin. */
export const THANKSGIVING_GAME_SUPER_ADMIN_ONLY = true

export const THANKSGIVING_GAME_PATH = '/thanksgiving-game'
export const GIFT_THIEF_PATH = '/gift-thief'

export const EVENT_MENU_ITEM = {
  title: '이벤트',
  path: THANKSGIVING_GAME_PATH,
  requiresSuperAdmin: true,
  children: [
    {
      title: '추수게임',
      path: THANKSGIVING_GAME_PATH,
      requiresSuperAdmin: true,
    },
    {
      title: '선물도둑 잡기',
      path: GIFT_THIEF_PATH,
      requiresSuperAdmin: true,
    },
  ],
}

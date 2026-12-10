export const ROTATE_MESSAGE = '화면을 가로로 돌려주세요!\n가로로 바뀌면 카운트다운 후 게임이 시작됩니다.'

export const PAUSE_MESSAGE =
  '일시정지\n화면이 세로로 돌아와 테스트가 멈췄습니다.\n다시 가로로 돌리면 테스트 화면으로 돌아갑니다.'

/** Which surface the test stage should show. Desktop never uses the rotate gate. */
export function resolveGiftThiefScreen({
  phase = 'ready',
  handheld = false,
  portrait = false,
  seenLandscape = false,
} = {}) {
  if (phase === 'story') {
    return 'story'
  }

  if (phase === 'guide') {
    return 'guide'
  }

  if (phase !== 'session') {
    return 'ready'
  }

  if (handheld && portrait) {
    return seenLandscape ? 'pause' : 'rotate'
  }

  return 'test'
}

/**
 * Orientation lock is optional. Skip it when fullscreen did not start,
 * the device is not a phone/tablet, or the browser has no lock API.
 */
export function shouldLockLandscape({
  fullscreenActive = false,
  handheld = false,
  orientationLockSupported = false,
} = {}) {
  return Boolean(fullscreenActive && handheld && orientationLockSupported)
}

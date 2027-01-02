export const BOARD_EDITOR_FEATURES = {
  enableImage: true,
  enableMultipleImages: true,
  enableImageResize: true,
  enableImageReorder: true,
  enableYoutube: true,
  enableVideo: true,
  enableThumbnail: true,
  autoHeight: true,
  stickyToolbar: true,
}

export const DAILY_QT_EDITOR_FEATURES = {
  ...BOARD_EDITOR_FEATURES,
  enableImage: false,
  enableMultipleImages: false,
  enableImageResize: false,
  enableImageReorder: false,
  enableYoutube: false,
  enableVideo: false,
  enableThumbnail: false,
}

export function resolveBoardEditorFeatures(features, hideMediaTools = false) {
  const base = hideMediaTools ? DAILY_QT_EDITOR_FEATURES : BOARD_EDITOR_FEATURES
  return {
    ...base,
    ...(features || {}),
  }
}

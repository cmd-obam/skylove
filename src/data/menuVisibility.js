function canSeeMenuItem(item, { isSuperAdmin, isLoggedIn, superAdminGate, canPlayGiftThief }) {
  if (item?.requiresAuth && !isLoggedIn) {
    return false
  }

  if (item?.requiresGiftThief) {
    return Boolean(canPlayGiftThief)
  }

  if (item?.requiresSuperAdmin) {
    if (!superAdminGate) {
      return true
    }

    return Boolean(isSuperAdmin)
  }

  return true
}

/**
 * Hide menu entries the viewer must not see.
 * requiresAuth: logged-in members only.
 * requiresSuperAdmin: super admin only while superAdminGate is on.
 * requiresGiftThief: super admin, admin, and senior pastor.
 * A group with no remaining children is hidden.
 */
export function filterVisibleMenuItems(
  items,
  {
    isSuperAdmin = false,
    isLoggedIn = false,
    superAdminGate = true,
    canPlayGiftThief = false,
  } = {},
) {
  const context = { isSuperAdmin, isLoggedIn, superAdminGate, canPlayGiftThief }

  return (items ?? [])
    .filter((item) => canSeeMenuItem(item, context))
    .map((item) => {
      if (!item.children) {
        return item
      }

      return {
        ...item,
        children: item.children.filter((child) => canSeeMenuItem(child, context)),
      }
    })
    .filter((item) => !item.children || item.children.length > 0)
}

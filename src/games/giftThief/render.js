import { ALLEY_CONFIG, RUNNER_COLORS, pixelsPerMeter, runnerCoat } from './config.js'
import { characterBox } from './physics.js'
import coinImageUrl from './coin.png'

const coinSprite = new Image()
coinSprite.decoding = 'async'
coinSprite.src = coinImageUrl

// Opaque coin inside the 1536×1024 sheet. The crop is square so the art is not stretched.
const COIN_CROP = { x: 334, y: 91, size: 866 }

export function createView(width, height, config = ALLEY_CONFIG, groundRatio = 0.84) {
  const ppm = pixelsPerMeter(width, height, config)
  const groundY = height * groundRatio

  return { width, height, ppm, groundY }
}

export function worldBoxToScreen(box, distance, view) {
  const width = box.w * view.ppm
  const height = box.h * view.ppm
  const x = (box.x - distance) * view.ppm
  const bottom = view.groundY - box.y * view.ppm

  return { x, y: bottom - height, w: width, h: height }
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function drawBackground(ctx, world, view) {
  const { width, height, groundY } = view
  const sky = ctx.createLinearGradient(0, 0, 0, groundY)
  sky.addColorStop(0, '#16324f')
  sky.addColorStop(0.55, '#4f86b0')
  sky.addColorStop(1, '#d5e7f2')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, width, height)

  ctx.fillStyle = '#f7f4ea'
  ctx.beginPath()
  ctx.arc(width * 0.82, height * 0.16, Math.min(width, height) * 0.05, 0, Math.PI * 2)
  ctx.fill()

  const farShift = (world.distance * 0.22 * view.ppm) % (width * 0.7)
  ctx.fillStyle = '#24384f'
  for (let index = -1; index < 4; index += 1) {
    const x = index * width * 0.7 - farShift
    ctx.fillRect(x, groundY - height * 0.34, width * 0.28, height * 0.34)
    ctx.fillRect(x + width * 0.34, groundY - height * 0.26, width * 0.22, height * 0.26)
    ctx.fillStyle = '#f3d48a'
    for (let row = 0; row < 3; row += 1) {
      ctx.fillRect(x + 18, groundY - height * 0.28 + row * 22, 14, 10)
      ctx.fillRect(x + width * 0.4, groundY - height * 0.2 + row * 20, 12, 9)
    }
    ctx.fillStyle = '#24384f'
  }

  const midShift = (world.distance * 0.48 * view.ppm) % 180
  ctx.fillStyle = '#6d8494'
  for (let index = -1; index < width / 90 + 2; index += 1) {
    const x = index * 180 - midShift
    ctx.fillRect(x, groundY - 46, 10, 46)
    ctx.fillRect(x + 70, groundY - 46, 10, 46)
    ctx.fillRect(x, groundY - 46, 80, 6)
  }

  ctx.fillStyle = '#f7fbff'
  ctx.fillRect(0, groundY, width, height - groundY)
  const groundShift = (world.distance * view.ppm) % 48
  ctx.strokeStyle = '#d5e4ee'
  ctx.lineWidth = 2
  for (let index = -1; index < width / 48 + 2; index += 1) {
    const x = index * 48 - groundShift
    ctx.beginPath()
    ctx.moveTo(x, groundY + 10)
    ctx.lineTo(x + 24, groundY + 10)
    ctx.stroke()
  }

  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  for (let index = 0; index < 18; index += 1) {
    const seed = index * 97
    const x = (seed * 13 + world.elapsed * (18 + (index % 5) * 8)) % (width + 20) - 10
    const y = (seed * 7 + world.elapsed * 26) % groundY
    ctx.fillRect(x, y, 3, 3)
  }
}

function drawTrash(ctx, rect) {
  ctx.fillStyle = '#2f6a45'
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 6)
  ctx.fill()
  ctx.fillStyle = '#214c31'
  ctx.fillRect(rect.x - rect.w * 0.06, rect.y, rect.w * 1.12, rect.h * 0.16)
}

function drawRecycling(ctx, rect) {
  ctx.fillStyle = '#2d74c4'
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 5)
  ctx.fill()
  ctx.fillStyle = '#f4f7fb'
  ctx.fillRect(rect.x + rect.w * 0.18, rect.y + rect.h * 0.22, rect.w * 0.64, rect.h * 0.12)
  ctx.fillRect(rect.x + rect.w * 0.42, rect.y + rect.h * 0.18, rect.w * 0.16, rect.h * 0.42)
}

function drawClothing(ctx, rect) {
  ctx.fillStyle = '#c47a32'
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 4)
  ctx.fill()
  ctx.fillStyle = '#8d541c'
  ctx.fillRect(rect.x + rect.w * 0.22, rect.y + rect.h * 0.18, rect.w * 0.56, rect.h * 0.1)
  ctx.fillStyle = '#f6e2c4'
  ctx.fillRect(rect.x + rect.w * 0.3, rect.y + rect.h * 0.38, rect.w * 0.4, rect.h * 0.16)
}

function drawWire(ctx, rect, view) {
  const bandTop = rect.y
  const bandHeight = Math.min(rect.h, view.ppm * 0.28)
  ctx.fillStyle = '#66717c'
  ctx.fillRect(rect.x, bandTop, 8, view.groundY - bandTop)
  ctx.fillRect(rect.x + rect.w - 8, bandTop, 8, view.groundY - bandTop)
  ctx.fillStyle = '#3e4650'
  ctx.fillRect(rect.x, bandTop, rect.w, bandHeight)
  ctx.strokeStyle = '#d7dde3'
  ctx.lineWidth = 2
  ctx.beginPath()
  const twists = Math.max(4, Math.floor(rect.w / 16))
  for (let index = 0; index <= twists; index += 1) {
    const x = rect.x + (rect.w * index) / twists
    const y = bandTop + (index % 2 === 0 ? 4 : bandHeight - 4)
    if (index === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
}

function drawObstacle(ctx, obstacle, distance, view) {
  const visual =
    obstacle.kind === 'overhead'
      ? { ...obstacle, h: 0.28 }
      : obstacle
  const rect = worldBoxToScreen(visual, distance, view)
  if (rect.x > view.width + 40 || rect.x + rect.w < -40) {
    return
  }

  if (obstacle.type === 'trash') drawTrash(ctx, rect)
  else if (obstacle.type === 'recycling') drawRecycling(ctx, rect)
  else if (obstacle.type === 'clothing') drawClothing(ctx, rect)
  else drawWire(ctx, rect, view)
}

function drawCoin(ctx, coin, distance, view, time) {
  const rect = worldBoxToScreen(coin, distance, view)
  if (rect.x > view.width + 20 || rect.x + rect.w < -20) {
    return
  }

  const cx = rect.x + rect.w / 2
  const cy = rect.y + rect.h / 2
  const pulse = 0.96 + Math.sin(time * 6 + coin.x) * 0.04
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(pulse, pulse)
  if (coinSprite.complete && coinSprite.naturalWidth > 0) {
    ctx.drawImage(
      coinSprite,
      COIN_CROP.x,
      COIN_CROP.y,
      COIN_CROP.size,
      COIN_CROP.size,
      -rect.w / 2,
      -rect.h / 2,
      rect.w,
      rect.h,
    )
  } else {
    ctx.fillStyle = '#f0c14a'
    ctx.beginPath()
    ctx.arc(0, 0, rect.w / 2, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

function drawRunner(ctx, world, view) {
  const box = characterBox(world, ALLEY_CONFIG)
  const rect = worldBoxToScreen(box, world.distance, view)
  const sliding = world.pose === 'slide'
  const coat = runnerCoat()
  ctx.save()
  ctx.translate(rect.x, rect.y + rect.h)
  if (world.invulnerableTime > 0 && Math.floor(world.elapsed * 14) % 2 === 0) {
    ctx.globalAlpha = 0.28
  }

  if (world.hitFlash > 0) {
    ctx.fillStyle = `rgba(255, 90, 90, ${Math.min(0.45, world.hitFlash)})`
    ctx.fillRect(-6, -rect.h - 8, rect.w + 12, rect.h + 16)
  }

  if (sliding) {
    ctx.fillStyle = coat
    roundRect(ctx, 0, -rect.h, rect.w, rect.h, 8)
    ctx.fill()
    ctx.fillStyle = RUNNER_COLORS.skin
    ctx.beginPath()
    ctx.arc(rect.w * 0.78, -rect.h * 0.55, Math.min(rect.h * 0.34, rect.w * 0.22), 0, Math.PI * 2)
    ctx.fill()
  } else {
    const stride = world.onGround ? Math.sin(world.distance * 7) * rect.h * 0.05 : 0
    ctx.fillStyle = RUNNER_COLORS.legs
    ctx.fillRect(rect.w * 0.18, -rect.h * 0.46, rect.w * 0.22, rect.h * 0.46 + stride)
    ctx.fillRect(rect.w * 0.58, -rect.h * 0.46, rect.w * 0.22, rect.h * 0.46 - stride)
    ctx.fillStyle = coat
    roundRect(ctx, rect.w * 0.08, -rect.h * 0.92, rect.w * 0.84, rect.h * 0.52, 8)
    ctx.fill()
    ctx.fillStyle = RUNNER_COLORS.skin
    ctx.beginPath()
    ctx.arc(rect.w * 0.5, -rect.h + rect.w * 0.34, rect.w * 0.32, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = RUNNER_COLORS.hat
    ctx.fillRect(rect.w * 0.16, -rect.h - rect.w * 0.08, rect.w * 0.68, rect.h * 0.08)
  }

  ctx.restore()

  if (world.hitFlash > 0.05) {
    ctx.fillStyle = '#ffd0d0'
    ctx.font = `700 ${Math.max(26, rect.h * 0.2)}px sans-serif`
    ctx.textAlign = 'left'
    ctx.fillText('충돌', rect.x + rect.w + 8, rect.y)
  }
}

export function drawAlley(ctx, world, view) {
  const shake = world.hitFlash > 0 ? Math.sin(world.elapsed * 40) * 4 * (world.hitFlash / 0.4) : 0
  ctx.clearRect(0, 0, view.width, view.height)
  ctx.save()
  ctx.translate(shake, 0)
  drawBackground(ctx, world, view)

  for (const obstacle of world.obstacles) {
    drawObstacle(ctx, obstacle, world.distance, view)
  }

  for (const coin of world.coinItems) {
    drawCoin(ctx, coin, world.distance, view, world.elapsed)
  }

  drawRunner(ctx, world, view)
  ctx.restore()
}

const clamp = (x, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, x))
const toward = (x, dest, dt, tau) => x + (dest - x) * (1 - Math.exp(-dt / tau))

// 全部时长使用秒，指针坐标以窗口高度为单位，原点在头部，向右、向上为正。
export class Behavior {
  constructor(config, random = Math.random) {
    this.config = config
    this.random = random
    this.x = this.y = this.t = this.dwell = this.stroke = this.grace = 0
    this.targetX = this.targetY = this.lean = this.hair = this.ears = 0
    this.pleased = this.attentive = this.roll = this.followX = this.followY = 0
    this.blinkAt = 2.4
    this.mode = 'idle'
    this.lastInside = false
  }
  step(dt, x, y, dragging = false) {
    dt = clamp(dt, 0.001, 0.1)
    const {timing, head} = this.config
    this.t += dt
    const t = this.t
    const inside = !dragging && Math.hypot(x, y * .89) < head.radius
    const vx = (x - this.x) / dt, vy = (y - this.y) / dt
    const moving = inside && this.lastInside && Math.hypot(vx, vy) > .077
    this.x = x
    this.y = y
    this.lastInside = inside
    this.dwell = inside ? this.dwell + dt : 0
    this.grace = moving ? timing.pause : Math.max(0, this.grace - dt)
    this.stroke = inside && this.grace > 0 ? this.stroke + dt : 0
    const next = this.stroke >= timing.pet ? 'pet' : this.dwell >= timing.hover ? 'hover' : 'idle'
    if (this.mode !== next) {
      if (next === 'pet' || this.mode === 'pet') this.blinkAt = t
      this.mode = next
    }
    this.pleased = toward(this.pleased, +(next === 'pet'), dt, .16)
    this.attentive = toward(this.attentive, +(next === 'hover'), dt, .24)
    this.lean = toward(this.lean, moving ? this.pleased * clamp(vx / .31) : 0, dt, .14)
    if (t > this.blinkAt + .195) this.blinkAt = t + 1.85 + this.random() * 3.4
    const blink = s => s < 0 || s > .177 ? 0 : Math.sin(Math.PI * Math.pow(s / .177, .81)) ** 2
    const sleep = this.pleased * .91
    const eye = delay => 1 - Math.max(sleep, blink(t - this.blinkAt - delay))
    const breath = Math.sin(t * 2 * Math.PI / timing.breath)
    const resting = Math.sin(t * .86) * .065 + Math.sin(t * 1.34) * .027
    this.targetX = toward(this.targetX, dragging ? 0 : Math.tanh(x * 2.55), dt, .066)
    this.targetY = toward(this.targetY, dragging ? 0 : Math.tanh(y * 2.65), dt, .076)
    this.followX = toward(this.followX, this.targetX + resting, dt, .24)
    this.followY = toward(this.followY, this.targetY + .065 * breath, dt, .29)
    this.roll = toward(this.roll, .32 * this.followX + this.lean + .43 * this.attentive + resting, dt, .17)
    this.ears = toward(this.ears, this.roll - .49 * this.attentive + .35 * this.pleased, dt, .105)
    this.hair = toward(this.hair, this.roll + .45 * this.followX, dt, .395)
    return {
      time: t, state: this.mode, breath,
      eyeL: eye(0), eyeR: eye(.012), gazeX: this.targetX, gazeY: this.targetY,
      yaw: this.followX, pitch: this.followY, roll: this.roll, sway: this.lean,
      hair: this.hair, ears: this.ears + .09 * Math.sin(t * 2.2),
      hover: this.attentive, pet: this.pleased
    }
  }
}

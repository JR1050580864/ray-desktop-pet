// Screen and window coordinates are in DIPs. Reserve room for the largest
// installed skin once, so zoom and outfit changes never resize the HWND.
const clamp = (n, lo, hi) => Math.round(Math.min(Math.max(n, lo), hi))

export function fitHeight(work, aspect, height) {
  return clamp(height, 220, Math.min(work.height - 16, 1300, Math.floor((work.width - 16) / aspect)))
}

export function desktopLayout(work, widest, aspect, height, feet, dragging = false) {
  const h = dragging ? height : fitHeight(work, aspect, height)
  const w = Math.round(h * aspect)
  const right = work.x + work.width, bottom = work.y + work.height
  const x = clamp(feet.x - w / 2, work.x - (dragging ? w * .65 : 0), right - w * (dragging ? .35 : 1))
  const y = clamp(feet.y - h, work.y - (dragging ? h * .10 : 0), bottom - h * (dragging ? .24 : 1))
  // Anchor the host to the requested feet, even when the current outfit
  // needs to slide inward. Switching back then restores the exact position.
  const tall = Math.max(h, Math.min(work.height - 16, 1300))
  const width = Math.max(w, Math.min(work.width - 16, Math.round(tall * widest)))
  const left = clamp(feet.x - width / 2, work.x, right - width)
  const top = clamp(feet.y - tall, work.y, bottom - tall)
  return {
    bounds: {x, y, width:w, height:h},
    host: {x:clamp(left, x + w - width, x), y:clamp(top, y + h - tall, y), width, height:tall}
  }
}

export function relativePoint({x,y,width,height}, px, py) {
  return [(px - x) / width, (py - y) / height]
}

// A tilted face can put the higher eye inside the crown's touch circle.
// Clip only its lower edge, retaining the stroke width and exit hysteresis.
export function headTouchRadius(head, pointerY, inside) {
  if (head.maxBelow != null && pointerY - head.y >= head.maxBelow * (inside ? 1.11 : 1)) return 0
  return head.radius
}

export function contains(host, box) {
  return box.x >= host.x && box.y >= host.y &&
    box.x + box.width <= host.x + host.width && box.y + box.height <= host.y + host.height
}

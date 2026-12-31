// Reserve the published number of each outfit even during a partial build.
export function liveCatalog(outfits, extra, available) {
  const live2D = { ...outfits }
  const slots = [...Object.keys(outfits), ...Object.keys(extra)]
  for (const [id, label] of Object.entries(extra)) {
    const files = ['rig.json', 'head4/parts.json', 'back4/parts.json', 'export/' + id + '.p2lrt']
    if (files.every(file => available(id, file))) live2D[id] = label
  }
  return { live2D, slots }
}

// Skin IDs and number keys are local to each operator. Unfinished skins keep
// their slot but must never route a key to another operator's model.
export function operatorCatalog(entries, available) {
  const operators = {}
  const valid = id => typeof id === 'string' && /^[A-Za-z][A-Za-z0-9_-]*$/.test(id)
  for (const [id,spec] of Object.entries(entries)) {
    if (id === 'Ray' || !valid(id) || !spec?.name || typeof spec.driver!=='string' ||
      !/^[a-z][a-z0-9-]*$/.test(spec.driver)) continue
    const {aspect,head,driver,name} = spec
    if (!Number.isFinite(aspect) || aspect <= 0 ||
      ![head?.x,head?.y,head?.radius].every(n=>Number.isFinite(n) && n>=0 && n<=1)) continue
    const slots = Object.keys(spec.skins ?? {}), skins = {}, outfits = {}, frames = {}
    for (const key of slots) {
      const skin = spec.skins[key]
      if (!valid(key) || !skin?.name || !valid(skin.model) || !available(driver,skin.model)) continue
      if(skin.head || skin.aspect !== undefined) {
        const ratio=skin.aspect ?? aspect, region=skin.head ?? head
        if(!Number.isFinite(ratio)||ratio<=0||![region?.x,region?.y,region?.radius].every(n=>Number.isFinite(n)&&n>=0&&n<=1))continue
        frames[key]={aspect:ratio,head:region}
      }
      skins[key] = skin.model
      outfits[key] = skin.name
    }
    if (Object.keys(skins).length) operators[id] = {name,driver,aspect,head,skins,outfits,slots,frames}
  }
  return operators
}

export function operatorFor(sheet, id = 'Ray', skin) {
  if (id === 'Ray') return { name:sheet.name, aspect:.55, head:sheet.head }
  const op=Object.hasOwn(sheet.operators ?? {},id) ? sheet.operators[id] : undefined
  return op && Object.hasOwn(op.frames ?? {},skin) ? {...op,...op.frames[skin]} : op
}

export function outfitsFor(sheet, mode, operator = 'Ray') {
  if (operator !== 'Ray') return mode === '2D' ? operatorFor(sheet,operator)?.outfits ?? {} : {}
  return mode === '2D' && sheet.live2D || sheet.outfits
}

export function slotsFor(sheet, mode, operator = 'Ray') {
  if (operator !== 'Ray') return mode === '2D' ? operatorFor(sheet,operator)?.slots ?? [] : []
  return mode === '2D' && sheet.slots || Object.keys(sheet.outfits)
}

export function wardrobe(sheet, state) {
  state.operator ??= 'Ray'
  const remembered = new Map()
  let common = state.outfit, resume
  return {
    operator(id) {
      if (typeof id !== 'string' || !operatorFor(sheet,id)) return
      if (state.mode !== '2D') this.mode('2D')
      if (id === state.operator) return
      remembered.set(state.operator,state.outfit)
      state.operator = id
      state.outfit = remembered.get(id) ?? Object.keys(outfitsFor(sheet,'2D',id))[0]
    },
    mode(next) {
      if (state.operator !== 'Ray') return
      if (state.mode === next) return
      if (!Object.hasOwn(outfitsFor(sheet, next), state.outfit)) {
        resume = state.outfit
        state.outfit = common
      } else if (resume && next === '2D') {
        state.outfit = resume
        resume = undefined
      }
      state.mode = next
    },
    choose(id) {
      const options = outfitsFor(sheet, state.mode, state.operator)
      if (id === undefined) {
        const keys = Object.keys(options)
        id = keys[(keys.indexOf(state.outfit) + 1) % keys.length]
      }
      if (!Object.hasOwn(options, id)) return
      state.outfit = id
      // An explicit change while away cancels the temporary fallback.
      if (state.operator === 'Ray' && Object.hasOwn(sheet.outfits, id)) {
        common = id
        resume = undefined
      }
    }
  }
}

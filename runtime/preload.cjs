const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('pet', {
  init: () => ipcRenderer.invoke('init'),
  snapshot: offset => ipcRenderer.invoke('snapshot',offset),
  proof: (id,data) => ipcRenderer.invoke('proof',id,data),
  frame: data => ipcRenderer.invoke('frame',data),
  done: () => ipcRenderer.send('done'),
  ready: () => ipcRenderer.send('ready'),
  report: e => ipcRenderer.send('error',String(e)),
  transparent: pass => ipcRenderer.send('transparent',!!pass),
  action: (what,value) => ipcRenderer.send('action',what,value),
  pointer: fn => ipcRenderer.on('pointer',(_,point)=>fn(...point)),
  state: fn => ipcRenderer.on('state',(_,state)=>fn(state))
})

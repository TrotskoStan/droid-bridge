import { ipcRenderer, contextBridge } from 'electron'

contextBridge.exposeInMainWorld('mtp', {
  connect: () => ipcRenderer.invoke('mtp:connect'),
  disconnect: () => ipcRenderer.invoke('mtp:disconnect'),
  ls: (parentId: number) => ipcRenderer.invoke('mtp:ls', parentId),
  download: (id: number, fileName: string) => ipcRenderer.invoke('mtp:download', id, fileName),
  onProgress: (cb: (data: { sent: number; total: number; percent: number }) => void) => {
    const listener = (_: unknown, data: { sent: number; total: number; percent: number }) => cb(data)
    ipcRenderer.on('mtp:progress', listener)
    return () => ipcRenderer.removeListener('mtp:progress', listener)
  },
  onDisconnected: (cb: () => void) => {
    const listener = () => cb()
    ipcRenderer.on('mtp:disconnected', listener)
    return () => ipcRenderer.removeListener('mtp:disconnected', listener)
  }
})

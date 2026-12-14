import { ipcRenderer, contextBridge, webUtils } from 'electron'

contextBridge.exposeInMainWorld('mtp', {
  connect: () => ipcRenderer.invoke('mtp:connect'),
  disconnect: () => ipcRenderer.invoke('mtp:disconnect'),
  ls: (parentId: number, storageId?: number) => ipcRenderer.invoke('mtp:ls', parentId, storageId),
  thumb: (id: number) => ipcRenderer.invoke('mtp:thumb', id),
  download: (id: number, fileName: string, fileSize?: number) => ipcRenderer.invoke('mtp:download', id, fileName, fileSize),
  uploadDialog: (parentId: number, storageId?: number) => ipcRenderer.invoke('mtp:upload-dialog', parentId, storageId),
  uploadPaths: (paths: string[], parentId: number, storageId?: number) =>
    ipcRenderer.invoke('mtp:upload-paths', paths, parentId, storageId),
  getPathForFile: (file: File) => webUtils.getPathForFile(file),
  mkdir: (name: string, parentId: number, storageId?: number) => ipcRenderer.invoke('mtp:mkdir', name, parentId, storageId),
  rm: (id: number) => ipcRenderer.invoke('mtp:rm', id),
  rename: (id: number, newName: string) => ipcRenderer.invoke('mtp:rename', id, newName),
  onProgress: (cb: (data: { sent: number; total: number; percent: number }) => void) => {
    const listener = (_: unknown, data: { sent: number; total: number; percent: number }) => cb(data)
    ipcRenderer.on('mtp:progress', listener)
    return () => ipcRenderer.removeListener('mtp:progress', listener)
  },
  showContextMenu: (item: { id: number; name: string; isDir: boolean }) =>
    ipcRenderer.send('mtp:context-menu', item),
  onMenuAction: (cb: (payload: { action: 'download' | 'rename' | 'delete'; item: any }) => void) => {
    const listener = (_: unknown, payload: any) => cb(payload)
    ipcRenderer.on('mtp:menu-action', listener)
    return () => ipcRenderer.removeListener('mtp:menu-action', listener)
  },
  onDisconnected: (cb: () => void) => {
    const listener = () => cb()
    ipcRenderer.on('mtp:disconnected', listener)
    return () => ipcRenderer.removeListener('mtp:disconnected', listener)
  }
})

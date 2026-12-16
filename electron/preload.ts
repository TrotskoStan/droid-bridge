import { ipcRenderer, contextBridge, webUtils } from 'electron'

type MenuAction = 'download' | 'copy' | 'paste' | 'rename' | 'delete'

contextBridge.exposeInMainWorld('mtp', {
  connect: () => ipcRenderer.invoke('mtp:connect'),
  disconnect: () => ipcRenderer.invoke('mtp:disconnect'),
  ls: (parentId: number, storageId?: number) =>
    ipcRenderer.invoke('mtp:ls', parentId, storageId),
  thumb: (id: number) => ipcRenderer.invoke('mtp:thumb', id),
  download: (id: number, fileName: string, fileSize?: number) =>
    ipcRenderer.invoke('mtp:download', id, fileName, fileSize),
  downloadMany: (
    entries: Array<{ id: number; name: string; size: number; isDir: boolean }>
  ) => ipcRenderer.invoke('mtp:download-many', entries),
  uploadDialog: (parentId: number, storageId?: number) =>
    ipcRenderer.invoke('mtp:upload-dialog', parentId, storageId),
  uploadPaths: (paths: string[], parentId: number, storageId?: number) =>
    ipcRenderer.invoke('mtp:upload-paths', paths, parentId, storageId),
  paste: (
    entries: Array<{ id: number; name: string; size: number; isDir: boolean }>,
    parentId: number,
    storageId?: number
  ) => ipcRenderer.invoke('mtp:paste', entries, parentId, storageId),
  getPathForFile: (file: File) => webUtils.getPathForFile(file),
  mkdir: (name: string, parentId: number, storageId?: number) =>
    ipcRenderer.invoke('mtp:mkdir', name, parentId, storageId),
  rm: (id: number) => ipcRenderer.invoke('mtp:rm', id),
  rename: (id: number, newName: string) =>
    ipcRenderer.invoke('mtp:rename', id, newName),
  cancel: () => ipcRenderer.send('mtp:cancel'),
  onProgress: (
    cb: (data: { sent: number; total: number; percent: number }) => void
  ) => {
    const listener = (
      _: unknown,
      data: { sent: number; total: number; percent: number }
    ) => cb(data)
    ipcRenderer.on('mtp:progress', listener)
    return () => ipcRenderer.removeListener('mtp:progress', listener)
  },
  onQueueItem: (
    cb: (data: {
      index: number
      totalCount: number
      name: string
      size: number
    }) => void
  ) => {
    const listener = (
      _: unknown,
      data: { index: number; totalCount: number; name: string; size: number }
    ) => cb(data)
    ipcRenderer.on('mtp:queue-item', listener)
    return () => ipcRenderer.removeListener('mtp:queue-item', listener)
  },
  showContextMenu: (
    item: { id: number; name: string; isDir: boolean },
    options?: { hasClipboard?: boolean; selectedCount?: number }
  ) => ipcRenderer.send('mtp:context-menu', item, options),
  onMenuAction: (cb: (payload: { action: MenuAction; item: any }) => void) => {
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

import { ipcMain } from 'electron'
import { mtpManager } from '../mtp/mtpManager'

export function registerFsHandlers(): void {
  ipcMain.handle(
    'mtp:ls',
    async (_event, parentId: number, storageId?: number) => {
      return await mtpManager.listDir(parentId, storageId)
    }
  )

  ipcMain.handle('mtp:thumb', async (_event, id: number) => {
    return await mtpManager.getThumbnail(id)
  })

  ipcMain.handle(
    'mtp:mkdir',
    async (_event, name: string, parentId: number, storageId?: number) => {
      await mtpManager.createFolder(name, parentId, storageId)
    }
  )

  ipcMain.handle('mtp:rm', async (_event, id: number) => {
    await mtpManager.deleteObject(id)
  })

  ipcMain.handle(
    'mtp:rename',
    async (_event, id: number, newName: string) => {
      await mtpManager.renameObject(id, newName)
    }
  )
}

import { app, dialog, ipcMain, type BrowserWindow } from 'electron'
import path from 'node:path'
import { mtpManager } from '../mtp/mtpManager'
import { runGuardedTransfer } from '../mtp/transferGuard'

export function registerTransferHandlers(
  getWindow: () => BrowserWindow | null
): void {
  ipcMain.on('mtp:cancel', () => {
    mtpManager.cancelTransfer()
  })

  ipcMain.handle(
    'mtp:download',
    async (_event, id: number, fileName: string, fileSize = 0) => {
      const win = getWindow()
      if (!win) return { canceled: true }

      const { canceled, filePath } = await dialog.showSaveDialog(win, {
        defaultPath: path.join(app.getPath('downloads'), fileName)
      })
      if (canceled || !filePath) return { canceled: true }

      return runGuardedTransfer(async () => {
        await mtpManager.downloadFile(id, filePath, fileSize)
        return { filePath }
      })
    }
  )

  ipcMain.handle(
    'mtp:upload-dialog',
    async (_event, parentId: number, storageId?: number) => {
      const win = getWindow()
      if (!win) return { canceled: true }

      const { canceled, filePaths } = await dialog.showOpenDialog(win, {
        properties: ['openFile', 'multiSelections']
      })
      if (canceled || filePaths.length === 0) return { canceled: true }

      return runGuardedTransfer(async () => {
        for (const filePath of filePaths) {
          await mtpManager.uploadFile(filePath, parentId, storageId)
        }
        return { count: filePaths.length }
      })
    }
  )

  ipcMain.handle(
    'mtp:upload-paths',
    async (
      _event,
      filePaths: string[],
      parentId: number,
      storageId?: number
    ) => {
      return runGuardedTransfer(async () => {
        for (const filePath of filePaths) {
          await mtpManager.uploadFile(filePath, parentId, storageId)
        }
        return { count: filePaths.length }
      })
    }
  )
}

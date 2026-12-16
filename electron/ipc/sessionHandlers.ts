import { ipcMain, type BrowserWindow } from 'electron'
import { mtpManager } from '../mtp/mtpManager'

export function registerSessionHandlers(
  getWindow: () => BrowserWindow | null
): void {
  ipcMain.handle('mtp:connect', async () => {
    return await mtpManager.connect(getWindow())
  })

  ipcMain.handle('mtp:disconnect', () => {
    mtpManager.disconnect()
  })
}

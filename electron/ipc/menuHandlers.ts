import { BrowserWindow, ipcMain } from 'electron'
import {
  showItemContextMenu,
  type ContextMenuItem,
  type ContextMenuOptions
} from '../app/menu'

export function registerMenuHandlers(): void {
  ipcMain.on(
    'mtp:context-menu',
    (event, item: ContextMenuItem, options?: ContextMenuOptions) => {
      const senderWin = BrowserWindow.fromWebContents(event.sender)
      if (!senderWin || senderWin.isDestroyed()) return
      showItemContextMenu(senderWin, item, options)
    }
  )
}

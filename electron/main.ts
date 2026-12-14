import { app, BrowserWindow, ipcMain, dialog, Menu, powerSaveBlocker } from 'electron'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { mtpManager } from './mtpManager'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

process.env.DIST = path.join(__dirname, '../dist')
process.env.VITE_PUBLIC = app.isPackaged
  ? process.env.DIST
  : path.join(process.env.DIST, '../public')

let win: BrowserWindow | null = null
const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']

function createWindow() {
  win = new BrowserWindow({
    width: 1020,
    height: 680,
    minWidth: 780,
    minHeight: 500,
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#1e1e1e',
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs')
    }
  })

  win.on('closed', () => {
    win = null
  })

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL)
  } else {
    win.loadFile(path.join(process.env.DIST!, 'index.html'))
  }
}

ipcMain.handle('mtp:connect', async () => {
  return await mtpManager.connect(win)
})

ipcMain.handle('mtp:disconnect', () => {
  mtpManager.disconnect()
})

ipcMain.handle('mtp:ls', async (_event, parentId: number, storageId?: number) => {
  return await mtpManager.listDir(parentId, storageId)
})

ipcMain.handle('mtp:thumb', async (_event, id: number) => {
  return await mtpManager.getThumbnail(id)
})

ipcMain.on('mtp:cancel', () => {
  mtpManager.cancelTransfer()
})

ipcMain.handle('mtp:download', async (_event, id: number, fileName: string, fileSize = 0) => {
  if (!win) return { canceled: true }
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    defaultPath: path.join(app.getPath('downloads'), fileName)
  })
  if (canceled || !filePath) return { canceled: true }

  const blockerId = powerSaveBlocker.start('prevent-app-suspension')
  try {
    await mtpManager.downloadFile(id, filePath, fileSize)
    return { canceled: false, filePath }
  } catch (e: any) {
    if (e.message === 'CANCELED') return { canceled: true }
    throw e
  } finally {
    powerSaveBlocker.stop(blockerId)
  }
})


ipcMain.handle('mtp:upload-dialog', async (_event, parentId: number, storageId?: number) => {
  if (!win) return { canceled: true }
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    properties: ['openFile', 'multiSelections']
  })
  if (canceled || filePaths.length === 0) return { canceled: true }

  const blockerId = powerSaveBlocker.start('prevent-app-suspension')
  try {
    for (const filePath of filePaths) {
      await mtpManager.uploadFile(filePath, parentId, storageId)
    }
    return { canceled: false, count: filePaths.length }
  } catch (e: any) {
    if (e.message === 'CANCELED') return { canceled: true }
    throw e
  } finally {
    powerSaveBlocker.stop(blockerId)
  }
})

ipcMain.handle('mtp:upload-paths', async (_event, filePaths: string[], parentId: number, storageId?: number) => {
  const blockerId = powerSaveBlocker.start('prevent-app-suspension')
  try {
    for (const filePath of filePaths) {
      await mtpManager.uploadFile(filePath, parentId, storageId)
    }
    return { canceled: false, count: filePaths.length }
  } catch (e: any) {
    if (e.message === 'CANCELED') return { canceled: true }
    throw e
  } finally {
    powerSaveBlocker.stop(blockerId)
  }
})

ipcMain.handle('mtp:mkdir', async (_event, name: string, parentId: number, storageId?: number) => {
  await mtpManager.createFolder(name, parentId, storageId)
})


ipcMain.handle('mtp:rm', async (_event, id: number) => {
  await mtpManager.deleteObject(id)
})

ipcMain.handle('mtp:rename', async (_event, id: number, newName: string) => {
  await mtpManager.renameObject(id, newName)
})

ipcMain.on('mtp:context-menu', (event, item: { id: number; name: string; isDir: boolean }) => {
  const senderWin = BrowserWindow.fromWebContents(event.sender)
  if (!senderWin) return

  const menu = Menu.buildFromTemplate([
    ...(!item.isDir
      ? [
        {
          label: 'Скачать на Mac',
          click: () => senderWin.webContents.send('mtp:menu-action', { action: 'download', item })
        },
        { type: 'separator' as const }
      ]
      : []),
    {
      label: 'Переименовать',
      click: () => senderWin.webContents.send('mtp:menu-action', { action: 'rename', item })
    },
    {
      label: 'Удалить',
      click: () => senderWin.webContents.send('mtp:menu-action', { action: 'delete', item })
    }
  ])

  menu.popup({ window: senderWin })
})

const cleanupAndExit = () => {
  mtpManager.disconnect()
  app.exit(0)
}

process.on('SIGINT', cleanupAndExit)
process.on('SIGTERM', cleanupAndExit)
process.on('SIGHUP', cleanupAndExit)

app.on('window-all-closed', () => {
  mtpManager.disconnect()
  app.quit()
  win = null
})

app.on('before-quit', () => {
  mtpManager.disconnect()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})

app.whenReady().then(createWindow)

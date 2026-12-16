import { app, BrowserWindow } from 'electron'
import path from 'node:path'

let mainWindow: BrowserWindow | null = null

export function getMainWindow(): BrowserWindow | null {
  return mainWindow && !mainWindow.isDestroyed() ? mainWindow : null
}

export function createMainWindow(electronRootDir: string): BrowserWindow {
  const distDir = path.join(electronRootDir, '../dist')
  process.env.DIST = distDir
  process.env.VITE_PUBLIC = app.isPackaged
    ? distDir
    : path.join(distDir, '../public')

  const win = new BrowserWindow({
    width: 1020,
    height: 680,
    minWidth: 780,
    minHeight: 500,
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#1e1e1e',
    webPreferences: {
      preload: path.join(electronRootDir, 'preload.mjs')
    }
  })

  win.on('closed', () => {
    if (mainWindow === win) {
      mainWindow = null
    }
  })

  const devServerUrl = process.env['VITE_DEV_SERVER_URL']
  if (devServerUrl) {
    win.loadURL(devServerUrl)
  } else {
    win.loadFile(path.join(distDir, 'index.html'))
  }

  mainWindow = win
  return win
}

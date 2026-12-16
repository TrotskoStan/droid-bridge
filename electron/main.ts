import { app } from 'electron'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerAppLifecycle } from './app/lifecycle'
import { createMainWindow, getMainWindow } from './app/window'
import { registerMtpIpc } from './ipc'
import { mtpManager } from './mtp/mtpManager'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const openWindow = () => {
  createMainWindow(__dirname)
}

registerMtpIpc(getMainWindow)

registerAppLifecycle({
  onCleanup: () => mtpManager.disconnect(),
  onCreateWindow: openWindow
})

app.whenReady().then(openWindow)

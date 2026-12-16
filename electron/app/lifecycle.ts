import { app, BrowserWindow } from 'electron'

interface LifecycleOptions {
  onCleanup: () => void
  onCreateWindow: () => void
}

export function registerAppLifecycle({
  onCleanup,
  onCreateWindow
}: LifecycleOptions): void {
  const cleanupAndExit = () => {
    onCleanup()
    app.exit(0)
  }

  process.on('SIGINT', cleanupAndExit)
  process.on('SIGTERM', cleanupAndExit)
  process.on('SIGHUP', cleanupAndExit)

  app.on('window-all-closed', () => {
    onCleanup()
    app.quit()
  })

  app.on('before-quit', () => {
    onCleanup()
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      onCreateWindow()
    }
  })
}

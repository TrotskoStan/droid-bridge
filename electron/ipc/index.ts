import type { BrowserWindow } from 'electron'
import { registerFsHandlers } from './fsHandlers'
import { registerMenuHandlers } from './menuHandlers'
import { registerSessionHandlers } from './sessionHandlers'
import { registerTransferHandlers } from './transferHandlers'

export function registerMtpIpc(getWindow: () => BrowserWindow | null): void {
  registerSessionHandlers(getWindow)
  registerFsHandlers()
  registerTransferHandlers(getWindow)
  registerMenuHandlers()
}

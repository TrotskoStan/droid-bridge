import { BrowserWindow, Menu } from 'electron'

export interface ContextMenuItem {
  id: number
  name: string
  isDir: boolean
}

export function showItemContextMenu(
  targetWindow: BrowserWindow,
  item: ContextMenuItem
): void {
  const sendAction = (action: 'download' | 'rename' | 'delete') => {
    if (targetWindow.isDestroyed()) return
    targetWindow.webContents.send('mtp:menu-action', { action, item })
  }

  const menu = Menu.buildFromTemplate([
    ...(!item.isDir
      ? [
          {
            label: 'Скачать на Mac',
            click: () => sendAction('download')
          },
          { type: 'separator' as const }
        ]
      : []),
    {
      label: 'Переименовать',
      click: () => sendAction('rename')
    },
    {
      label: 'Удалить',
      click: () => sendAction('delete')
    }
  ])

  menu.popup({ window: targetWindow })
}

import { BrowserWindow, Menu } from 'electron'

export type ContextMenuAction =
  | 'download'
  | 'copy'
  | 'paste'
  | 'rename'
  | 'delete'

export interface ContextMenuItem {
  id: number
  name: string
  isDir: boolean
}

export interface ContextMenuOptions {
  hasClipboard?: boolean
  selectedCount?: number
}

export function showItemContextMenu(
  targetWindow: BrowserWindow,
  item: ContextMenuItem,
  options: ContextMenuOptions = {}
): void {
  const sendAction = (action: ContextMenuAction) => {
    if (targetWindow.isDestroyed()) return
    targetWindow.webContents.send('mtp:menu-action', { action, item })
  }

  const count = options.selectedCount ?? 1
  const suffix = count > 1 ? ` (${count})` : ''

  const menu = Menu.buildFromTemplate([
    ...(!item.isDir
      ? [
          {
            label: `Скачать на Mac${suffix}`,
            click: () => sendAction('download')
          },
          {
            label: `Копировать${suffix}`,
            click: () => sendAction('copy')
          },
          { type: 'separator' as const }
        ]
      : []),
    ...(options.hasClipboard
      ? [
          {
            label: 'Вставить сюда',
            click: () => sendAction('paste')
          },
          { type: 'separator' as const }
        ]
      : []),
    ...(count === 1
      ? [
          {
            label: 'Переименовать',
            click: () => sendAction('rename')
          }
        ]
      : []),
    {
      label: `Удалить${suffix}`,
      click: () => sendAction('delete')
    }
  ])

  menu.popup({ window: targetWindow })
}

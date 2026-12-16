import type { SelectionModifiers } from '../../hooks/useSelection'
import type { MtpItem, ViewMode } from '../../types/mtp'
import { FileCard } from './FileCard'
import { FileRow } from './FileRow'

interface FileBrowserProps {
  items: MtpItem[]
  viewMode: ViewMode
  selectedSet: Set<number>
  error: string | null
  onSelectItem: (id: number, modifiers: SelectionModifiers) => void
  onClearSelection: () => void
  onOpen: (item: MtpItem) => void
  onContextMenu: (item: MtpItem) => void
}

export function FileBrowser({
  items,
  viewMode,
  selectedSet,
  error,
  onSelectItem,
  onClearSelection,
  onOpen,
  onContextMenu
}: FileBrowserProps) {
  const handleItemClick = (e: React.MouseEvent, item: MtpItem) => {
    onSelectItem(item.id, {
      metaKey: e.metaKey,
      ctrlKey: e.ctrlKey,
      shiftKey: e.shiftKey
    })
  }

  const handleItemContextMenu = (e: React.MouseEvent, item: MtpItem) => {
    e.preventDefault()
    onContextMenu(item)
  }

  return (
    <div
      className="file-list"
      onClick={(e) => e.target === e.currentTarget && onClearSelection()}
    >
      {error && (
        <div className="error-box" style={{ marginBottom: 10 }}>
          {error}
        </div>
      )}

      {viewMode === 'list' ? (
        <table>
          <thead>
            <tr>
              <th>Имя</th>
              <th style={{ width: 120 }}>Размер</th>
              <th style={{ width: 180 }}>Дата изменения</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <FileRow
                key={item.id}
                item={item}
                selected={selectedSet.has(item.id)}
                onSelect={(e) => handleItemClick(e, item)}
                onOpen={() => onOpen(item)}
                onContextMenu={(e) => handleItemContextMenu(e, item)}
              />
            ))}
          </tbody>
        </table>
      ) : (
        <div
          className="file-grid"
          onClick={(e) => e.target === e.currentTarget && onClearSelection()}
        >
          {items.map((item) => (
            <FileCard
              key={item.id}
              item={item}
              selected={selectedSet.has(item.id)}
              onSelect={(e) => handleItemClick(e, item)}
              onOpen={() => onOpen(item)}
              onContextMenu={(e) => handleItemContextMenu(e, item)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

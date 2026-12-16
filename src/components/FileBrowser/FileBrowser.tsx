import type { MtpItem, ViewMode } from '../../types/mtp'
import { FileCard } from './FileCard'
import { FileRow } from './FileRow'

interface FileBrowserProps {
  items: MtpItem[]
  viewMode: ViewMode
  selectedId: number | null
  error: string | null
  onSelect: (id: number | null) => void
  onOpen: (item: MtpItem) => void
  onContextMenu: (item: MtpItem) => void
}

export function FileBrowser({
  items,
  viewMode,
  selectedId,
  error,
  onSelect,
  onOpen,
  onContextMenu
}: FileBrowserProps) {
  const handleItemContextMenu = (e: React.MouseEvent, item: MtpItem) => {
    e.preventDefault()
    onSelect(item.id)
    onContextMenu(item)
  }

  return (
    <div
      className="file-list"
      onClick={(e) => e.target === e.currentTarget && onSelect(null)}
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
                selected={selectedId === item.id}
                onSelect={() => onSelect(item.id)}
                onOpen={() => onOpen(item)}
                onContextMenu={(e) => handleItemContextMenu(e, item)}
              />
            ))}
          </tbody>
        </table>
      ) : (
        <div
          className="file-grid"
          onClick={(e) => e.target === e.currentTarget && onSelect(null)}
        >
          {items.map((item) => (
            <FileCard
              key={item.id}
              item={item}
              selected={selectedId === item.id}
              onSelect={() => onSelect(item.id)}
              onOpen={() => onOpen(item)}
              onContextMenu={(e) => handleItemContextMenu(e, item)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

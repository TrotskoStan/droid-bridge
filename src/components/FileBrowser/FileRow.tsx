import { useThumbnail } from '../../hooks/useThumbnail'
import type { MtpItem } from '../../types/mtp'
import { formatBytes, formatDate } from '../../utils/format'
import { ItemPreview } from './ItemPreview'

export interface FileItemViewProps {
  item: MtpItem
  selected: boolean
  onSelect: (e: React.MouseEvent) => void
  onOpen: () => void
  onContextMenu: (e: React.MouseEvent) => void
}

export function FileRow({
  item,
  selected,
  onSelect,
  onOpen,
  onContextMenu
}: FileItemViewProps) {
  const { thumbUrl, ref } = useThumbnail<HTMLTableRowElement>(item)

  return (
    <tr
      ref={ref}
      className={`item-row ${selected ? 'selected' : ''}`}
      onClick={onSelect}
      onDoubleClick={onOpen}
      onContextMenu={onContextMenu}
    >
      <td>
        <div className="name-cell">
          <ItemPreview
            item={item}
            thumbUrl={thumbUrl}
            imageClassName="item-thumb"
            iconClassName="item-icon"
          />
          <span>{item.name}</span>
        </div>
      </td>
      <td className="muted">{item.isDir ? '—' : formatBytes(item.size)}</td>
      <td className="muted">{formatDate(item.mtime)}</td>
    </tr>
  )
}

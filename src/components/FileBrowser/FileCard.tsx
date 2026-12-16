import { useThumbnail } from '../../hooks/useThumbnail'
import type { FileItemViewProps } from './FileRow'
import { ItemPreview } from './ItemPreview'

export function FileCard({
  item,
  selected,
  onSelect,
  onOpen,
  onContextMenu
}: FileItemViewProps) {
  const { thumbUrl, ref } = useThumbnail<HTMLDivElement>(item)

  return (
    <div
      ref={ref}
      className={`grid-card ${selected ? 'selected' : ''}`}
      onClick={onSelect}
      onDoubleClick={onOpen}
      onContextMenu={onContextMenu}
    >
      <div className="grid-card__preview">
        <ItemPreview item={item} thumbUrl={thumbUrl} />
      </div>
      <div className="grid-card__name" title={item.name}>
        {item.name}
      </div>
    </div>
  )
}

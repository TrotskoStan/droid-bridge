import { MEDIA_EXT } from '../../constants/files'
import type { MtpItem } from '../../types/mtp'

interface ItemPreviewProps {
  item: MtpItem
  thumbUrl: string | null
  imageClassName?: string
  iconClassName?: string
}

export function ItemPreview({
  item,
  thumbUrl,
  imageClassName,
  iconClassName
}: ItemPreviewProps) {
  if (thumbUrl) {
    return <img className={imageClassName} src={thumbUrl} alt="" />
  }

  const icon = item.isDir ? '📁' : MEDIA_EXT.test(item.name) ? '🖼️' : '📄'
  return <span className={iconClassName}>{icon}</span>
}

import type { Crumb, DeviceInfo, MtpItem, MtpStorage } from '../../types/mtp'
import { formatBytes } from '../../utils/format'
import { getStorageLabel, getStorageUsagePercent } from '../../utils/storage'

interface SidebarProps {
  device: DeviceInfo | null
  activeStorage: MtpStorage | undefined
  activeStorageId: number | undefined
  quickDirs: MtpItem[]
  rootCrumbName: string
  onConnect: () => void
  onSelectStorage: (storage: MtpStorage, index: number) => void
  onOpenFolder: (folderId: number, nextCrumbs: Crumb[]) => void
}

export function Sidebar({
  device,
  activeStorage,
  activeStorageId,
  quickDirs,
  rootCrumbName,
  onConnect,
  onSelectStorage,
  onOpenFolder
}: SidebarProps) {
  const usedPercent = activeStorage ? getStorageUsagePercent(activeStorage) : 0

  return (
    <aside className="sidebar">
      <div className="sidebar__section">
        <div className="sidebar__title">{device ? device.name : 'Устройства'}</div>
        {device ? (
          device.storages.map((st, idx) => (
            <div
              key={st.id}
              className={`sidebar__item ${activeStorageId === st.id ? 'active' : ''}`}
              onClick={() => onSelectStorage(st, idx)}
            >
              <span>{idx === 0 ? '📱' : '💾'}</span>
              <span>{getStorageLabel(st, idx)}</span>
            </div>
          ))
        ) : (
          <div className="sidebar__item" onClick={onConnect}>
            <span>🔌</span>
            <span>Подключить Android</span>
          </div>
        )}
      </div>

      {device && (
        <div className="sidebar__section">
          <div className="sidebar__title">Быстрый доступ</div>
          {quickDirs.map((dir) => (
            <div
              key={dir.id}
              className="sidebar__item"
              onClick={() =>
                onOpenFolder(dir.id, [
                  { id: 0, name: rootCrumbName },
                  { id: dir.id, name: dir.name }
                ])
              }
            >
              <span>📁</span>
              <span>{dir.name}</span>
            </div>
          ))}
        </div>
      )}

      {device && activeStorage && (
        <div className="sidebar__storage">
          <div>{device.model}</div>
          <div className="bar">
            <div className="fill" style={{ width: `${usedPercent}%` }} />
          </div>
          <div>
            Свободно {formatBytes(activeStorage.freeSpace)} из{' '}
            {formatBytes(activeStorage.totalSpace)}
          </div>
        </div>
      )}
    </aside>
  )
}

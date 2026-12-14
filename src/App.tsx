import { useEffect, useState } from 'react'
import './App.scss'

interface DeviceInfo {
  model: string
  name: string
  storageId: number
  totalSpace: number
  freeSpace: number
}

interface MtpItem {
  id: number
  parentId: number
  name: string
  isDir: boolean
  size: number
  mtime: number
}

interface Crumb {
  id: number
  name: string
}

declare global {
  interface Window {
    mtp: {
      connect: () => Promise<DeviceInfo>
      disconnect: () => Promise<void>
      ls: (parentId: number) => Promise<MtpItem[]>
      download: (id: number, fileName: string) => Promise<{ canceled: boolean; filePath?: string }>
      onProgress: (cb: (data: { sent: number; total: number; percent: number }) => void) => () => void
      onDisconnected: (cb: () => void) => () => void
    }
  }
}

function formatBytes(bytes: number): string {
  if (!bytes) return '—'
  const units = ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ']
  let i = 0
  let val = bytes
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024
    i++
  }
  return `${val.toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}

function formatDate(unix: number): string {
  if (!unix) return '—'
  return new Date(unix * 1000).toLocaleString('ru-RU', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export function App() {
  const [device, setDevice] = useState<DeviceInfo | null>(null)
  const [items, setItems] = useState<MtpItem[]>([])
  const [crumbs, setCrumbs] = useState<Crumb[]>([{ id: 0, name: 'Внутренняя память' }])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [statusText, setStatusText] = useState('Готов к подключению')

  useEffect(() => {
    const offProgress = window.mtp.onProgress((data) => {
      setProgress(data.percent)
      setStatusText(`Скачивание: ${data.percent}% (${formatBytes(data.sent)} / ${formatBytes(data.total)})`)
    })
    const offDisconnect = window.mtp.onDisconnected(() => {
      setDevice(null)
      setItems([])
      setStatusText('Устройство отключено')
    })
    return () => {
      offProgress()
      offDisconnect()
    }
  }, [])

    const openFolder = async (folderId: number, nextCrumbs?: Crumb[]) => {
    if (loading) return
    setLoading(true)
    setError(null)
    setStatusText('Чтение папки по USB...')
    try {
      const list = await window.mtp.ls(folderId)
      setItems(list)
      setSelectedId(null)
      if (nextCrumbs) setCrumbs(nextCrumbs)
      setStatusText(`Объектов: ${list.length}`)
    } catch (e: any) {
      setError(e.message || 'Ошибка чтения папки')
      setStatusText('Ошибка чтения')
    } finally {
      setLoading(false)
    }
  }

  const handleConnect = async () => {
    setLoading(true)
    setError(null)
    setStatusText('Подключение к Android...')
    try {
      const info = await window.mtp.connect()
      setDevice(info)
      const rootCrumbs = [{ id: 0, name: 'Внутренняя память' }]
      await openFolder(0, rootCrumbs)
    } catch (e: any) {
      setError(e.message || 'Не удалось подключиться')
      setStatusText('Ошибка подключения')
      setLoading(false)
    }
  }

  const handleDoubleClick = (item: MtpItem) => {
    if (item.isDir) {
      openFolder(item.id, [...crumbs, { id: item.id, name: item.name }])
    } else {
      handleDownload(item)
    }
  }

  const handleDownload = async (item: MtpItem) => {
    if (item.isDir) return
    try {
      setProgress(0)
      const res = await window.mtp.download(item.id, item.name)
      if (!res.canceled) {
        setStatusText(`Сохранено: ${item.name}`)
      } else {
        setStatusText(`Объектов: ${items.length}`)
      }
    } catch (e: any) {
      setError(e.message || 'Ошибка скачивания')
    } finally {
      setProgress(null)
    }
  }

  const selectedItem = items.find((i) => i.id === selectedId) || null
  const usedSpace = device ? device.totalSpace - device.freeSpace : 0
  const usedPercent = device && device.totalSpace > 0 ? Math.round((usedSpace / device.totalSpace) * 100) : 0

  return (
    <div className="finder-app">
      <aside className="sidebar">
        <div className="sidebar__section">
          <div className="sidebar__title">Устройства</div>
          {device ? (
            <div
              className="sidebar__item active"
              onClick={() => openFolder(0, [{ id: 0, name: 'Внутренняя память' }])}
            >
              <span>📱</span>
              <span>{device.name}</span>
            </div>
          ) : (
            <div className="sidebar__item" onClick={handleConnect}>
              <span>🔌</span>
              <span>Подключить Android</span>
            </div>
          )}
        </div>

        {device && (
          <div className="sidebar__section">
            <div className="sidebar__title">Быстрый доступ</div>
            {items
              .filter((i) => i.isDir && ['DCIM', 'Download', 'Pictures', 'Documents', 'Movies'].includes(i.name))
              .map((dir) => (
                <div
                  key={dir.id}
                  className="sidebar__item"
                  onClick={() =>
                    openFolder(dir.id, [
                      { id: 0, name: 'Внутренняя память' },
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

        {device && (
          <div className="sidebar__storage">
            <div>{device.model}</div>
            <div className="bar">
              <div className="fill" style={{ width: `${usedPercent}%` }} />
            </div>
            <div>
              Свободно {formatBytes(device.freeSpace)} из {formatBytes(device.totalSpace)}
            </div>
          </div>
        )}
      </aside>

      <main className="main-area">
        <header className="toolbar">
          <div className="toolbar__left">
            {device && crumbs.length > 1 && (
              <button
                className="btn"
                onClick={() => {
                  const prev = crumbs.slice(0, -1)
                  openFolder(prev[prev.length - 1].id, prev)
                }}
              >
                ← Назад
              </button>
            )}
            <div className="breadcrumbs">
              {device &&
                crumbs.map((c, idx) => (
                  <span key={c.id} onClick={() => openFolder(c.id, crumbs.slice(0, idx + 1))}>
                    {idx > 0 ? `/ ${c.name}` : c.name}
                  </span>
                ))}
            </div>
          </div>

          <div className="toolbar__right">
            {selectedItem && !selectedItem.isDir && (
              <button
                className="btn btn--primary"
                disabled={progress !== null}
                onClick={() => handleDownload(selectedItem)}
              >
                Скачать на Mac
              </button>
            )}
            <button className="btn" onClick={handleConnect} disabled={loading}>
              {device ? 'Переподключить' : 'Подключить USB'}
            </button>
          </div>
        </header>

        {!device ? (
          <div className="empty-state">
            <h3>Android не подключён</h3>
            <p>Подключите телефон по кабелю, разблокируйте экран и выберите режим «Передача файлов».</p>
            {error && <div className="error-box">{error}</div>}
            <button className="btn btn--primary" onClick={handleConnect} disabled={loading}>
              {loading ? 'Поиск устройства...' : 'Подключить телефон'}
            </button>
          </div>
        ) : (
          <div className="file-list">
            {error && (
              <div className="error-box" style={{ marginBottom: 10 }}>
                {error}
              </div>
            )}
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
                  <tr
                    key={item.id}
                    className={`item-row ${selectedId === item.id ? 'selected' : ''}`}
                    onClick={() => setSelectedId(item.id)}
                    onDoubleClick={() => handleDoubleClick(item)}
                  >
                    <td>
                      {item.isDir ? '📁' : '📄'} {item.name}
                    </td>
                    <td className="muted">{item.isDir ? '—' : formatBytes(item.size)}</td>
                    <td className="muted">{formatDate(item.mtime)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <footer className="statusbar">
          <span>{statusText}</span>
          <span>{device ? `USB · MTP (${device.model})` : 'Ожидание USB'}</span>
        </footer>
      </main>
    </div>
  )
}

export default App

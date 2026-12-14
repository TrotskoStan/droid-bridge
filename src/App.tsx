import { useEffect, useRef, useState } from 'react'
import './App.scss'

interface MtpStorage {
  id: number
  name: string
  totalSpace: number
  freeSpace: number
}

interface DeviceInfo {
  model: string
  name: string
  storages: MtpStorage[]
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

interface TransferState {
  direction: 'download' | 'upload'
  label: string
  percent: number
  sent: number
  total: number
  speed: string
  eta: string
}

declare global {
  interface Window {
    mtp: {
      connect: () => Promise<DeviceInfo>
      disconnect: () => Promise<void>
      ls: (parentId: number, storageId?: number) => Promise<MtpItem[]>
      thumb: (id: number) => Promise<string | null>
      download: (id: number, fileName: string, fileSize?: number) => Promise<{ canceled: boolean; filePath?: string }>
      uploadDialog: (parentId: number, storageId?: number) => Promise<{ canceled: boolean; count?: number }>
      uploadPaths: (paths: string[], parentId: number, storageId?: number) => Promise<{ canceled?: boolean; count: number }>
      getPathForFile: (file: File) => string
      mkdir: (name: string, parentId: number, storageId?: number) => Promise<void>
      rm: (id: number) => Promise<void>
      rename: (id: number, newName: string) => Promise<void>
      cancel: () => void
      showContextMenu: (item: { id: number; name: string; isDir: boolean }) => void
      onMenuAction: (cb: (payload: { action: 'download' | 'rename' | 'delete'; item: MtpItem }) => void) => () => void
      onProgress: (cb: (data: { sent: number; total: number; percent: number }) => void) => () => void
      onDisconnected: (cb: () => void) => () => void
    }
  }
}

const MEDIA_EXT = /\.(jpe?g|png|webp|heic|gif|mp4|mov|mkv|avi)$/i

function formatBytes(bytes: number): string {
  if (!bytes) return '0 Б'
  const units = ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ']
  let i = 0
  let val = bytes
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024
    i++
  }
  return `${val.toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}

function formatDuration(seconds: number): string {
  if (!isFinite(seconds) || seconds <= 0) return 'расчёт...'
  const s = Math.round(seconds)
  if (s < 60) return `осталось ${s} сек`
  const mins = Math.floor(s / 60)
  const remSec = s % 60
  if (mins < 60) return `осталось ${mins} мин ${remSec} сек`
  const hours = Math.floor(mins / 60)
  const remMin = mins % 60
  return `осталось ${hours} ч ${remMin} мин`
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

function getStorageLabel(storage: MtpStorage, index: number): string {
  const lower = storage.name.toLowerCase()
  if (lower.includes('card') || lower.includes('sd') || index > 0) {
    return storage.name && storage.name !== 'Storage' ? `SD-карта (${storage.name})` : 'SD-карта'
  }
  return 'Внутренняя память'
}

function useThumbnail(item: MtpItem) {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null)
  const ref = useRef<any>(null)
  const requestedRef = useRef(false)

  useEffect(() => {
    if (item.isDir || !MEDIA_EXT.test(item.name) || requestedRef.current) return
    const el = ref.current
    if (!el) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !requestedRef.current) {
          requestedRef.current = true
          observer.disconnect()
          window.mtp.thumb(item.id).then((url) => {
            if (url) setThumbUrl(url)
          })
        }
      },
      { rootMargin: '160px' }
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [item.id, item.isDir, item.name])

  return { thumbUrl, ref }
}

function FileRow({
  item,
  selected,
  onSelect,
  onOpen,
  onContextMenu
}: {
  item: MtpItem
  selected: boolean
  onSelect: () => void
  onOpen: () => void
  onContextMenu: (e: React.MouseEvent) => void
}) {
  const { thumbUrl, ref } = useThumbnail(item)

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
          {thumbUrl ? (
            <img className="item-thumb" src={thumbUrl} alt="" />
          ) : (
            <span className="item-icon">{item.isDir ? '📁' : MEDIA_EXT.test(item.name) ? '🖼️' : '📄'}</span>
          )}
          <span>{item.name}</span>
        </div>
      </td>
      <td className="muted">{item.isDir ? '—' : formatBytes(item.size)}</td>
      <td className="muted">{formatDate(item.mtime)}</td>
    </tr>
  )
}

function FileCard({
  item,
  selected,
  onSelect,
  onOpen,
  onContextMenu
}: {
  item: MtpItem
  selected: boolean
  onSelect: () => void
  onOpen: () => void
  onContextMenu: (e: React.MouseEvent) => void
}) {
  const { thumbUrl, ref } = useThumbnail(item)

  return (
    <div
      ref={ref}
      className={`grid-card ${selected ? 'selected' : ''}`}
      onClick={onSelect}
      onDoubleClick={onOpen}
      onContextMenu={onContextMenu}
    >
      <div className="grid-card__preview">
        {thumbUrl ? (
          <img src={thumbUrl} alt="" />
        ) : (
          <span>{item.isDir ? '📁' : MEDIA_EXT.test(item.name) ? '🖼️' : '📄'}</span>
        )}
      </div>
      <div className="grid-card__name" title={item.name}>
        {item.name}
      </div>
    </div>
  )
}

export function App() {
  const [device, setDevice] = useState<DeviceInfo | null>(null)
  const [activeStorageId, setActiveStorageId] = useState<number | undefined>(undefined)
  const [items, setItems] = useState<MtpItem[]>([])
  const [crumbs, setCrumbs] = useState<Crumb[]>([{ id: 0, name: 'Внутренняя память' }])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list')
  const [loading, setLoading] = useState(false)
  const [busyTransfer, setBusyTransfer] = useState(false)
  const [isDragOver, setIsDragOver] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [statusText, setStatusText] = useState('Готов к подключению')
  const [transferState, setTransferState] = useState<TransferState | null>(null)

  const [modalMode, setModalMode] = useState<'mkdir' | 'rename' | null>(null)
  const [modalInput, setModalInput] = useState('')
  const transferStartRef = useRef<{ time: number; bytes: number }>({ time: 0, bytes: 0 })

  const currentFolderId = crumbs[crumbs.length - 1]?.id ?? 0
  const selectedItem = items.find((i) => i.id === selectedId) || null
  const activeStorage = device?.storages.find((s) => s.id === activeStorageId) || device?.storages[0]

  useEffect(() => {
    const offProgress = window.mtp.onProgress((data) => {
      const now = Date.now()
      if (data.sent === 0 || transferStartRef.current.time === 0) {
        transferStartRef.current = { time: now, bytes: data.sent }
      }
      const elapsedSec = (now - transferStartRef.current.time) / 1000
      const bytesPerSec = elapsedSec > 0.3 ? data.sent / elapsedSec : 0
      const speed = bytesPerSec > 0 ? `${formatBytes(bytesPerSec)}/с` : 'расчёт...'
      const eta = bytesPerSec > 0 ? formatDuration((data.total - data.sent) / bytesPerSec) : 'расчёт...'

      setTransferState((prev) =>
        prev
          ? {
              ...prev,
              percent: data.percent,
              sent: data.sent,
              total: data.total,
              speed,
              eta
            }
          : null
      )
      setStatusText(`Передача: ${data.percent}% · ${speed}`)
    })

    const offDisconnect = window.mtp.onDisconnected(() => {
      setDevice(null)
      setActiveStorageId(undefined)
      setItems([])
      setTransferState(null)
      setBusyTransfer(false)
      setStatusText('Устройство отключено')
    })

    return () => {
      offProgress()
      offDisconnect()
    }
  }, [])

  useEffect(() => {
    return window.mtp.onMenuAction(({ action, item }) => {
      setSelectedId(item.id)
      if (action === 'download') {
        handleDownload(item)
      } else if (action === 'rename') {
        setModalInput(item.name)
        setModalMode('rename')
      } else if (action === 'delete') {
        deleteItemById(item)
      }
    })
  })

  const openFolder = async (folderId: number, nextCrumbs?: Crumb[], targetStorageId?: number) => {
    if (loading) return
    const stId = targetStorageId ?? activeStorageId
    setLoading(true)
    setError(null)
    setStatusText('Чтение папки по USB...')
    try {
      const list = await window.mtp.ls(folderId, stId)
      setItems(list)
      setSelectedId(null)
      if (targetStorageId !== undefined) setActiveStorageId(targetStorageId)
      if (nextCrumbs) setCrumbs(nextCrumbs)
      setStatusText(`Объектов: ${list.length}`)
    } catch (e: any) {
      setError(e.message || 'Ошибка чтения папки')
      setStatusText('Ошибка чтения')
    } finally {
      setLoading(false)
    }
  }

  const refreshCurrent = () => openFolder(currentFolderId, undefined, activeStorageId)

  const selectStorage = (storage: MtpStorage, index: number) => {
    const label = getStorageLabel(storage, index)
    openFolder(0, [{ id: 0, name: label }], storage.id)
  }

  const handleConnect = async () => {
    setLoading(true)
    setError(null)
    setStatusText('Подключение к Android...')
    try {
      const info = await window.mtp.connect()
      setDevice(info)
      const firstStorage = info.storages[0]
      const initialStorageId = firstStorage?.id
      setActiveStorageId(initialStorageId)

      const rootLabel = firstStorage ? getStorageLabel(firstStorage, 0) : 'Внутренняя память'
      setCrumbs([{ id: 0, name: rootLabel }])

      const list = await window.mtp.ls(0, initialStorageId)
      setItems(list)
      setSelectedId(null)
      setStatusText(`Объектов: ${list.length}`)
    } catch (e: any) {
      setError(e.message || 'Не удалось подключиться')
      setStatusText('Ошибка подключения')
    } finally {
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
    if (item.isDir || busyTransfer) return
    setBusyTransfer(true)
    setError(null)
    transferStartRef.current = { time: 0, bytes: 0 }
    setTransferState({
      direction: 'download',
      label: item.name,
      percent: 0,
      sent: 0,
      total: item.size,
      speed: 'подготовка...',
      eta: 'расчёт...'
    })
    try {
      const res = await window.mtp.download(item.id, item.name, item.size)
      setStatusText(res.canceled ? 'Скачивание отменено' : `Скачано: ${item.name}`)
    } catch (e: any) {
      setError(e.message || 'Ошибка скачивания')
      setStatusText('Ошибка скачивания')
    } finally {
      setBusyTransfer(false)
      setTransferState(null)
    }
  }

  const handleUploadDialog = async () => {
    if (!device || busyTransfer) return
    setBusyTransfer(true)
    setError(null)
    transferStartRef.current = { time: 0, bytes: 0 }
    setTransferState({
      direction: 'upload',
      label: 'Загрузка файлов на Android...',
      percent: 0,
      sent: 0,
      total: 0,
      speed: 'подготовка...',
      eta: 'расчёт...'
    })
    try {
      const res = await window.mtp.uploadDialog(currentFolderId, activeStorageId)
      if (!res.canceled) {
        await refreshCurrent()
        setStatusText(`Загружено файлов: ${res.count}`)
      } else {
        setStatusText('Загрузка отменена')
      }
    } catch (e: any) {
      setError(e.message || 'Ошибка загрузки на телефон')
      setStatusText('Ошибка загрузки')
    } finally {
      setBusyTransfer(false)
      setTransferState(null)
    }
  }

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragOver(false)
    if (!device || busyTransfer) return

    const files = Array.from(e.dataTransfer.files)
    if (files.length === 0) return

    const paths = files.map((f) => window.mtp.getPathForFile(f)).filter(Boolean)
    if (paths.length === 0) return

    setBusyTransfer(true)
    setError(null)
    transferStartRef.current = { time: 0, bytes: 0 }
    setTransferState({
      direction: 'upload',
      label: files.length === 1 ? files[0].name : `Файлов: ${files.length}`,
      percent: 0,
      sent: 0,
      total: files.reduce((acc, f) => acc + f.size, 0),
      speed: 'подготовка...',
      eta: 'расчёт...'
    })
    try {
      const res = await window.mtp.uploadPaths(paths, currentFolderId, activeStorageId)
      if (!res.canceled) {
        await refreshCurrent()
        setStatusText(`Загружено по Drag & Drop: ${paths.length}`)
      } else {
        setStatusText('Загрузка отменена')
      }
    } catch (e: any) {
      setError(e.message || 'Ошибка перетаскивания на телефон')
      setStatusText('Ошибка загрузки')
    } finally {
      setBusyTransfer(false)
      setTransferState(null)
    }
  }

  const deleteItemById = async (target: MtpItem) => {
    if (busyTransfer) return
    const ok = window.confirm(`Удалить «${target.name}» с телефона?`)
    if (!ok) return

    setLoading(true)
    setError(null)
    try {
      await window.mtp.rm(target.id)
      setLoading(false)
      await refreshCurrent()
    } catch (e: any) {
      setError(e.message || 'Не удалось удалить')
      setLoading(false)
    }
  }

  const submitModal = async (e: React.FormEvent) => {
    e.preventDefault()
    const name = modalInput.trim()
    if (!name) return

    setModalMode(null)
    setLoading(true)
    setError(null)
    try {
      if (modalMode === 'mkdir') {
        await window.mtp.mkdir(name, currentFolderId, activeStorageId)
      } else if (modalMode === 'rename' && selectedItem) {
        await window.mtp.rename(selectedItem.id, name)
      }
      setLoading(false)
      await refreshCurrent()
    } catch (e: any) {
      setError(e.message || 'Ошибка операции')
      setLoading(false)
    }
  }

  const usedSpace = activeStorage ? activeStorage.totalSpace - activeStorage.freeSpace : 0
  const usedPercent =
    activeStorage && activeStorage.totalSpace > 0 ? Math.round((usedSpace / activeStorage.totalSpace) * 100) : 0

  return (
    <div className="finder-app">
      <aside className="sidebar">
        <div className="sidebar__section">
          <div className="sidebar__title">{device ? device.name : 'Устройства'}</div>
          {device ? (
            device.storages.map((st, idx) => (
              <div
                key={st.id}
                className={`sidebar__item ${activeStorageId === st.id ? 'active' : ''}`}
                onClick={() => selectStorage(st, idx)}
              >
                <span>{idx === 0 ? '📱' : '💾'}</span>
                <span>{getStorageLabel(st, idx)}</span>
              </div>
            ))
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
                      { id: 0, name: crumbs[0]?.name || 'Память' },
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
              Свободно {formatBytes(activeStorage.freeSpace)} из {formatBytes(activeStorage.totalSpace)}
            </div>
          </div>
        )}
      </aside>

      <main
        className={`main-area ${isDragOver ? 'drag-over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          if (device) setIsDragOver(true)
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
      >
        <header className="toolbar">
          <div className="toolbar__left">
            {device && crumbs.length > 1 && (
              <button
                className="btn"
                title="Назад"
                disabled={loading || busyTransfer}
                onClick={() => {
                  const prev = crumbs.slice(0, -1)
                  openFolder(prev[prev.length - 1].id, prev)
                }}
              >
                ←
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
            {device && (
              <>
                <div className="view-toggle">
                  <button
                    title="Список"
                    className={viewMode === 'list' ? 'active' : ''}
                    onClick={() => setViewMode('list')}
                  >
                    ☰
                  </button>
                  <button
                    title="Сетка"
                    className={viewMode === 'grid' ? 'active' : ''}
                    onClick={() => setViewMode('grid')}
                  >
                    ⊞
                  </button>
                </div>

                <button
                  className="btn"
                  title="Новая папка"
                  disabled={loading || busyTransfer}
                  onClick={() => {
                    setModalInput('')
                    setModalMode('mkdir')
                  }}
                >
                  + 📁
                </button>

                <button
                  className="btn btn--primary"
                  disabled={loading || busyTransfer}
                  onClick={handleUploadDialog}
                >
                  ↑ Загрузить
                </button>
              </>
            )}

            <button
              className="btn"
              title={device ? 'Переподключить' : 'Подключить USB'}
              onClick={handleConnect}
              disabled={loading || busyTransfer}
            >
              {device ? '↻' : 'Подключить USB'}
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
          <div className="file-list" onClick={(e) => e.target === e.currentTarget && setSelectedId(null)}>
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
                      onSelect={() => setSelectedId(item.id)}
                      onOpen={() => handleDoubleClick(item)}
                      onContextMenu={(e) => {
                        e.preventDefault()
                        setSelectedId(item.id)
                        window.mtp.showContextMenu(item)
                      }}
                    />
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="file-grid" onClick={(e) => e.target === e.currentTarget && setSelectedId(null)}>
                {items.map((item) => (
                  <FileCard
                    key={item.id}
                    item={item}
                    selected={selectedId === item.id}
                    onSelect={() => setSelectedId(item.id)}
                    onOpen={() => handleDoubleClick(item)}
                    onContextMenu={(e) => {
                      e.preventDefault()
                      setSelectedId(item.id)
                      window.mtp.showContextMenu(item)
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {transferState && (
          <div className="transfer-panel">
            <div className="transfer-panel__top">
              <span>
                {transferState.direction === 'download' ? '↓ Скачивание:' : '↑ Загрузка:'}{' '}
                <strong>{transferState.label}</strong>
              </span>
              <button className="btn btn--danger" onClick={() => window.mtp.cancel()}>
                Отменить
              </button>
            </div>
            <div className="transfer-panel__bar">
              <div className="fill" style={{ width: `${transferState.percent}%` }} />
            </div>
            <div className="transfer-panel__meta">
              <span>
                {transferState.percent}% ({formatBytes(transferState.sent)} / {formatBytes(transferState.total)})
              </span>
              <span>
                {transferState.speed} · {transferState.eta}
              </span>
            </div>
          </div>
        )}

        <footer className="statusbar">
          <span>{statusText}</span>
          <span>{device ? `USB · MTP (${device.model})` : 'Ожидание USB'}</span>
        </footer>
      </main>

      {modalMode && (
        <div className="modal-backdrop" onClick={() => setModalMode(null)}>
          <form className="modal-box" onClick={(e) => e.stopPropagation()} onSubmit={submitModal}>
            <h4>{modalMode === 'mkdir' ? 'Новая папка на телефоне' : 'Переименовать'}</h4>
            <input
              autoFocus
              value={modalInput}
              onChange={(e) => setModalInput(e.target.value)}
              placeholder="Введите имя..."
            />
            <div className="modal-actions">
              <button type="button" className="btn" onClick={() => setModalMode(null)}>
                Отмена
              </button>
              <button type="submit" className="btn btn--primary">
                Сохранить
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export default App

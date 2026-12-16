import { useCallback, useEffect, useState } from 'react'
import { QUICK_ACCESS_DIRS } from '../constants/files'
import type { Crumb, DeviceInfo, MtpItem, MtpStorage } from '../types/mtp'
import { getStorageLabel } from '../utils/storage'
import { clearThumbnailCache } from './useThumbnail'

interface UseMtpSessionOptions {
  onStatus: (text: string) => void
  onError: (message: string | null) => void
  onDisconnected: () => void
}

function extractQuickDirs(list: MtpItem[]): MtpItem[] {
  const allowed = new Set<string>(QUICK_ACCESS_DIRS)
  return list.filter((i) => i.isDir && allowed.has(i.name))
}

export function useMtpSession({
  onStatus,
  onError,
  onDisconnected
}: UseMtpSessionOptions) {
  const [device, setDevice] = useState<DeviceInfo | null>(null)
  const [activeStorageId, setActiveStorageId] = useState<number | undefined>(
    undefined
  )
  const [items, setItems] = useState<MtpItem[]>([])
  const [quickDirs, setQuickDirs] = useState<MtpItem[]>([])
  const [crumbs, setCrumbs] = useState<Crumb[]>([
    { id: 0, name: 'Внутренняя память' }
  ])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)

  const currentFolderId = crumbs[crumbs.length - 1]?.id ?? 0
  const selectedItem = items.find((i) => i.id === selectedId) ?? null
  const activeStorage =
    device?.storages.find((s) => s.id === activeStorageId) ??
    device?.storages[0]

  useEffect(() => {
    return window.mtp.onDisconnected(() => {
      clearThumbnailCache()
      setDevice(null)
      setActiveStorageId(undefined)
      setItems([])
      setQuickDirs([])
      onDisconnected()
      onStatus('Устройство отключено')
    })
  }, [onDisconnected, onStatus])

  const openFolder = useCallback(
    async (
      folderId: number,
      nextCrumbs?: Crumb[],
      targetStorageId?: number
    ) => {
      if (loading) return
      const stId = targetStorageId ?? activeStorageId
      setLoading(true)
      onError(null)
      onStatus('Чтение папки по USB...')
      try {
        const list = await window.mtp.ls(folderId, stId)
        setItems(list)
        if (folderId === 0) setQuickDirs(extractQuickDirs(list))
        setSelectedId(null)
        if (targetStorageId !== undefined) setActiveStorageId(targetStorageId)
        if (nextCrumbs) setCrumbs(nextCrumbs)
        onStatus(`Объектов: ${list.length}`)
      } catch (e: any) {
        onError(e.message || 'Ошибка чтения папки')
        onStatus('Ошибка чтения')
      } finally {
        setLoading(false)
      }
    },
    [activeStorageId, loading, onError, onStatus]
  )

  const refreshCurrent = useCallback(async () => {
    const list = await window.mtp.ls(currentFolderId, activeStorageId)
    setItems(list)
    if (currentFolderId === 0) setQuickDirs(extractQuickDirs(list))
    setSelectedId(null)
    onStatus(`Объектов: ${list.length}`)
  }, [activeStorageId, currentFolderId, onStatus])

  const selectStorage = useCallback(
    (storage: MtpStorage, index: number) => {
      const label = getStorageLabel(storage, index)
      openFolder(0, [{ id: 0, name: label }], storage.id)
    },
    [openFolder]
  )

  const connect = useCallback(async () => {
    setLoading(true)
    onError(null)
    onStatus('Подключение к Android...')
    try {
      clearThumbnailCache()
      const info = await window.mtp.connect()
      setDevice(info)
      const firstStorage = info.storages[0]
      const initialStorageId = firstStorage?.id
      setActiveStorageId(initialStorageId)

      const rootLabel = firstStorage
        ? getStorageLabel(firstStorage, 0)
        : 'Внутренняя память'
      setCrumbs([{ id: 0, name: rootLabel }])

      const list = await window.mtp.ls(0, initialStorageId)
      setItems(list)
      setQuickDirs(extractQuickDirs(list))
      setSelectedId(null)
      onStatus(`Объектов: ${list.length}`)
    } catch (e: any) {
      onError(e.message || 'Не удалось подключиться')
      onStatus('Ошибка подключения')
    } finally {
      setLoading(false)
    }
  }, [onError, onStatus])

  const createFolder = useCallback(
    async (name: string) => {
      setLoading(true)
      onError(null)
      try {
        await window.mtp.mkdir(name, currentFolderId, activeStorageId)
        await refreshCurrent()
      } catch (e: any) {
        onError(e.message || 'Ошибка операции')
      } finally {
        setLoading(false)
      }
    },
    [activeStorageId, currentFolderId, onError, refreshCurrent]
  )

  const renameItem = useCallback(
    async (id: number, newName: string) => {
      setLoading(true)
      onError(null)
      try {
        await window.mtp.rename(id, newName)
        await refreshCurrent()
      } catch (e: any) {
        onError(e.message || 'Ошибка операции')
      } finally {
        setLoading(false)
      }
    },
    [onError, refreshCurrent]
  )

  const removeItem = useCallback(
    async (id: number) => {
      setLoading(true)
      onError(null)
      try {
        await window.mtp.rm(id)
        clearThumbnailCache(id)
        await refreshCurrent()
      } catch (e: any) {
        onError(e.message || 'Не удалось удалить')
      } finally {
        setLoading(false)
      }
    },
    [onError, refreshCurrent]
  )

  return {
    device,
    activeStorage,
    activeStorageId,
    items,
    quickDirs,
    crumbs,
    currentFolderId,
    selectedId,
    selectedItem,
    loading,
    setSelectedId,
    connect,
    openFolder,
    refreshCurrent,
    selectStorage,
    createFolder,
    renameItem,
    removeItem
  }
}

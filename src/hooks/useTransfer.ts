import { useCallback, useEffect, useRef, useState } from 'react'
import type { MtpItem, TransferState } from '../types/mtp'
import { formatBytes, formatDuration } from '../utils/format'

interface UseTransferOptions {
    onStatus: (text: string) => void
    onError: (message: string | null) => void
    onUploadComplete: () => Promise<void>
}

export function useTransfer({
    onStatus,
    onError,
    onUploadComplete
}: UseTransferOptions) {
    const [transferState, setTransferState] = useState<TransferState | null>(null)
    const [busyTransfer, setBusyTransfer] = useState(false)
    const startRef = useRef<{ time: number; bytes: number }>({ time: 0, bytes: 0 })

    const callbacksRef = useRef({ onStatus, onError, onUploadComplete })
    callbacksRef.current = { onStatus, onError, onUploadComplete }

    useEffect(() => {
        return window.mtp.onProgress((data) => {
            const now = Date.now()
            if (data.sent === 0 || startRef.current.time === 0) {
                startRef.current = { time: now, bytes: data.sent }
            }
            const elapsedSec = (now - startRef.current.time) / 1000
            const bytesPerSec = elapsedSec > 0.3 ? data.sent / elapsedSec : 0
            const speed =
                bytesPerSec > 0 ? `${formatBytes(bytesPerSec)}/с` : 'расчёт...'
            const eta =
                bytesPerSec > 0
                    ? formatDuration((data.total - data.sent) / bytesPerSec)
                    : 'расчёт...'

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
            callbacksRef.current.onStatus(`Передача: ${data.percent}% · ${speed}`)
        })
    }, [])

    useEffect(() => {
        return window.mtp.onQueueItem((data) => {
            startRef.current = { time: 0, bytes: 0 }
            setTransferState((prev) =>
                prev
                    ? {
                        ...prev,
                        label: `${data.index} из ${data.totalCount} · ${data.name}`,
                        percent: 0,
                        sent: 0,
                        total: data.size,
                        speed: 'подготовка...',
                        eta: 'расчёт...'
                    }
                    : null
            )
        })
    }, [])

    const resetTransfer = useCallback(() => {
        setBusyTransfer(false)
        setTransferState(null)
    }, [])

    const downloadItem = useCallback(
        async (item: MtpItem) => {
            if (item.isDir || busyTransfer) return
            setBusyTransfer(true)
            callbacksRef.current.onError(null)
            startRef.current = { time: 0, bytes: 0 }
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
                callbacksRef.current.onStatus(
                    res.canceled ? 'Скачивание отменено' : `Скачано: ${item.name}`
                )
            } catch (e: any) {
                callbacksRef.current.onError(e.message || 'Ошибка скачивания')
                callbacksRef.current.onStatus('Ошибка скачивания')
            } finally {
                resetTransfer()
            }
        },
        [busyTransfer, resetTransfer]
    )

    const uploadViaDialog = useCallback(
        async (parentId: number, storageId?: number) => {
            if (busyTransfer) return
            setBusyTransfer(true)
            callbacksRef.current.onError(null)
            startRef.current = { time: 0, bytes: 0 }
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
                const res = await window.mtp.uploadDialog(parentId, storageId)
                if (!res.canceled) {
                    await callbacksRef.current.onUploadComplete()
                    callbacksRef.current.onStatus(`Загружено файлов: ${res.count}`)
                } else {
                    callbacksRef.current.onStatus('Загрузка отменена')
                }
            } catch (e: any) {
                callbacksRef.current.onError(e.message || 'Ошибка загрузки на телефон')
                callbacksRef.current.onStatus('Ошибка загрузки')
            } finally {
                resetTransfer()
            }
        },
        [busyTransfer, resetTransfer]
    )

    const uploadDroppedFiles = useCallback(
        async (files: File[], parentId: number, storageId?: number) => {
            if (busyTransfer || files.length === 0) return
            const paths = files.map((f) => window.mtp.getPathForFile(f)).filter(Boolean)
            if (paths.length === 0) return

            setBusyTransfer(true)
            callbacksRef.current.onError(null)
            startRef.current = { time: 0, bytes: 0 }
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
                const res = await window.mtp.uploadPaths(paths, parentId, storageId)
                if (!res.canceled) {
                    await callbacksRef.current.onUploadComplete()
                    callbacksRef.current.onStatus(
                        `Загружено по Drag & Drop: ${paths.length}`
                    )
                } else {
                    callbacksRef.current.onStatus('Загрузка отменена')
                }
            } catch (e: any) {
                callbacksRef.current.onError(
                    e.message || 'Ошибка перетаскивания на телефон'
                )
                callbacksRef.current.onStatus('Ошибка загрузки')
            } finally {
                resetTransfer()
            }
        },
        [busyTransfer, resetTransfer]
    )

    const downloadItems = useCallback(
        async (entries: MtpItem[]) => {
            const files = entries.filter((item) => !item.isDir)
            if (busyTransfer || files.length === 0) return
            if (files.length === 1) {
                await downloadItem(files[0])
                return
            }

            setBusyTransfer(true)
            callbacksRef.current.onError(null)
            startRef.current = { time: 0, bytes: 0 }
            setTransferState({
                direction: 'download',
                label: `Файлов: ${files.length}`,
                percent: 0,
                sent: 0,
                total: files.reduce((acc, f) => acc + f.size, 0),
                speed: 'подготовка...',
                eta: 'расчёт...'
            })
            try {
                const res = await window.mtp.downloadMany(
                    files.map(({ id, name, size, isDir }) => ({ id, name, size, isDir }))
                )
                callbacksRef.current.onStatus(
                    res.canceled
                        ? 'Скачивание отменено'
                        : `Скачано файлов: ${res.count ?? files.length}`
                )
            } catch (e: any) {
                callbacksRef.current.onError(e.message || 'Ошибка скачивания')
                callbacksRef.current.onStatus('Ошибка скачивания')
            } finally {
                resetTransfer()
            }
        },
        [busyTransfer, downloadItem, resetTransfer]
    )

    const pasteItems = useCallback(
        async (entries: MtpItem[], parentId: number, storageId?: number) => {
            const files = entries.filter((item) => !item.isDir)
            if (busyTransfer || files.length === 0) return

            setBusyTransfer(true)
            callbacksRef.current.onError(null)
            startRef.current = { time: 0, bytes: 0 }
            setTransferState({
                direction: 'upload',
                label:
                    files.length === 1
                        ? `Копирование: ${files[0].name}`
                        : `Копирование файлов: ${files.length}`,
                percent: 0,
                sent: 0,
                total: files.reduce((acc, f) => acc + f.size, 0),
                speed: 'подготовка...',
                eta: 'расчёт...'
            })
            try {
                const res = await window.mtp.paste(
                    files.map(({ id, name, size, isDir }) => ({ id, name, size, isDir })),
                    parentId,
                    storageId
                )
                if (!res.canceled) {
                    await callbacksRef.current.onUploadComplete()
                    callbacksRef.current.onStatus(`Вставлено файлов: ${res.count ?? 0}`)
                } else {
                    callbacksRef.current.onStatus('Вставка отменена')
                }
            } catch (e: any) {
                callbacksRef.current.onError(e.message || 'Ошибка вставки файлов')
                callbacksRef.current.onStatus('Ошибка вставки')
            } finally {
                resetTransfer()
            }
        },
        [busyTransfer, resetTransfer]
    )

    const cancelTransfer = useCallback(() => {
        window.mtp.cancel()
    }, [])

    return {
        transferState,
        busyTransfer,
        downloadItem,
        downloadItems,
        uploadViaDialog,
        uploadDroppedFiles,
        pasteItems,
        cancelTransfer,
        resetTransfer
    }
}

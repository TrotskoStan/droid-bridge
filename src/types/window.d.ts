import type { DeviceInfo, MenuAction, MtpItem } from './mtp'

export interface TransferProgressPayload {
    sent: number
    total: number
    percent: number
}

export interface MenuActionPayload {
    action: MenuAction
    item: MtpItem
}

export interface ContextMenuOptions {
    hasClipboard?: boolean
    selectedCount?: number
}

export interface QueueItemPayload {
    index: number
    totalCount: number
    name: string
    size: number
}

export interface MtpBridgeApi {
    connect: () => Promise<DeviceInfo>
    disconnect: () => Promise<void>
    ls: (parentId: number, storageId?: number) => Promise<MtpItem[]>
    thumb: (id: number) => Promise<string | null>
    download: (
        id: number,
        fileName: string,
        fileSize?: number
    ) => Promise<{ canceled: boolean; filePath?: string }>
    downloadMany: (
        entries: Array<{ id: number; name: string; size: number; isDir: boolean }>
    ) => Promise<{ canceled: boolean; count?: number; targetDir?: string }>
    uploadDialog: (
        parentId: number,
        storageId?: number
    ) => Promise<{ canceled: boolean; count?: number }>
    uploadPaths: (
        paths: string[],
        parentId: number,
        storageId?: number
    ) => Promise<{ canceled?: boolean; count: number }>
    paste: (
        entries: Array<{ id: number; name: string; size: number; isDir: boolean }>,
        parentId: number,
        storageId?: number
    ) => Promise<{ canceled?: boolean; count?: number }>
    getPathForFile: (file: File) => string
    mkdir: (name: string, parentId: number, storageId?: number) => Promise<void>
    rm: (id: number) => Promise<void>
    rename: (id: number, newName: string) => Promise<void>
    cancel: () => void
    showContextMenu: (
        item: { id: number; name: string; isDir: boolean },
        options?: ContextMenuOptions
    ) => void
    onMenuAction: (cb: (payload: MenuActionPayload) => void) => () => void
    onProgress: (cb: (data: TransferProgressPayload) => void) => () => void
    onQueueItem: (cb: (data: QueueItemPayload) => void) => () => void
    onDisconnected: (cb: () => void) => () => void
}

declare global {
    interface Window {
        mtp: MtpBridgeApi
    }
}

export { }

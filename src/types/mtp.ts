export interface MtpStorage {
  id: number
  name: string
  totalSpace: number
  freeSpace: number
}

export interface DeviceInfo {
  model: string
  name: string
  storages: MtpStorage[]
}

export interface MtpItem {
  id: number
  parentId: number
  name: string
  isDir: boolean
  size: number
  mtime: number
}

export interface Crumb {
  id: number
  name: string
}

export interface TransferState {
  direction: 'download' | 'upload'
  label: string
  percent: number
  sent: number
  total: number
  speed: string
  eta: string
}

export type ViewMode = 'list' | 'grid'
export type ModalMode = 'mkdir' | 'rename'
export type MenuAction = 'download' | 'copy' | 'paste' | 'rename' | 'delete'

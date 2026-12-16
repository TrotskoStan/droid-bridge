import type { MtpStorage } from '../types/mtp'

export function getStorageLabel(storage: MtpStorage, index: number): string {
  const lower = storage.name.toLowerCase()
  if (lower.includes('card') || lower.includes('sd') || index > 0) {
    return storage.name && storage.name !== 'Storage'
      ? `SD-карта (${storage.name})`
      : 'SD-карта'
  }
  return 'Внутренняя память'
}

export function getStorageUsagePercent(storage: MtpStorage): number {
  if (storage.totalSpace <= 0) return 0
  const used = storage.totalSpace - storage.freeSpace
  return Math.round((used / storage.totalSpace) * 100)
}

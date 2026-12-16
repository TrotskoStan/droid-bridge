import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { mtpManager } from './mtpManager'

export interface ClipboardEntry {
  id: number
  name: string
  size: number
  isDir: boolean
}

export async function copyItemsToFolder(
  entries: ClipboardEntry[],
  targetParentId: number,
  targetStorageId?: number
): Promise<number> {
  const files = entries.filter((entry) => !entry.isDir)
  if (files.length === 0) return 0

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'droidbridge-copy-'))
  let copiedCount = 0

  try {
    for (const file of files) {
      const safeName = path.basename(file.name)
      const tempFilePath = path.join(tempDir, safeName)

      await mtpManager.downloadFile(file.id, tempFilePath, file.size)
      await mtpManager.uploadFile(tempFilePath, targetParentId, targetStorageId)
      await fs.rm(tempFilePath, { force: true })
      copiedCount += 1
    }
    return copiedCount
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true })
  }
}

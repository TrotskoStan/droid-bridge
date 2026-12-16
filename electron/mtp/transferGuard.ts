import { powerSaveBlocker } from 'electron'

export type TransferResult<T extends Record<string, unknown> = Record<string, never>> =
  | { canceled: true }
  | ({ canceled: false } & T)

export async function runGuardedTransfer<T extends Record<string, unknown>>(
  task: () => Promise<T>
): Promise<TransferResult<T>> {
  const blockerId = powerSaveBlocker.start('prevent-app-suspension')
  try {
    const payload = await task()
    return { canceled: false, ...payload }
  } catch (e: any) {
    if (e?.message === 'CANCELED') {
      return { canceled: true }
    }
    throw e
  } finally {
    if (powerSaveBlocker.isStarted(blockerId)) {
      powerSaveBlocker.stop(blockerId)
    }
  }
}

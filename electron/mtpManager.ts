import { spawn, execSync, ChildProcessWithoutNullStreams } from 'node:child_process'
import path from 'node:path'
import readline from 'node:readline'
import { app, BrowserWindow } from 'electron'

export interface MtpStorage {
    id: number
    name: string
    totalSpace: number
    freeSpace: number
}

export interface MtpDeviceInfo {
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

interface QueuedCommand {
    cmd: string
    resolve: (data: any) => void
    reject: (err: Error) => void
}

class MtpManager {
    private proc: ChildProcessWithoutNullStreams | null = null
    private queue: QueuedCommand[] = []
    private activeCommand: QueuedCommand | null = null
    private thumbCache = new Map<number, string | null>()

    private getBinaryPath(): string {
        if (app.isPackaged) {
            return path.join(process.resourcesPath, 'bin', 'mtp-bridge')
        }
        return path.join(process.cwd(), 'resources', 'bin', 'mtp-bridge')
    }

    private killConflictingAgents(): void {
        try {
            execSync(
                'killall -9 adb "Android File Transfer Agent" ptpcamerad mscamerad-xpc icdd 2>/dev/null || true'
            )
        } catch {
            // ignore
        }
    }

    private flushQueueWithError(message: string): void {
        const err = new Error(message)
        if (this.activeCommand) {
            this.activeCommand.reject(err)
            this.activeCommand = null
        }
        while (this.queue.length > 0) {
            this.queue.shift()?.reject(err)
        }
    }

    private processNext(): void {
        if (this.activeCommand || this.queue.length === 0 || !this.proc) return
        this.activeCommand = this.queue.shift()!
        this.proc.stdin.write(`${this.activeCommand.cmd}\n`)
    }

    public async connect(win: BrowserWindow | null): Promise<MtpDeviceInfo> {
        this.disconnect()
        this.killConflictingAgents()

        return new Promise((resolve, reject) => {
            const binPath = this.getBinaryPath()
            const child = spawn(binPath, [], { stdio: ['pipe', 'pipe', 'pipe'] })
            this.proc = child

            const rl = readline.createInterface({ input: child.stdout })
            let isReady = false

            rl.on('line', (line) => {
                const trimmed = line.trim()
                if (!trimmed.startsWith('{')) return

                try {
                    const msg = JSON.parse(trimmed)

                    if (msg.event === 'ready') {
                        isReady = true
                        resolve({
                            model: msg.model || 'Android',
                            name: msg.name || 'Android Device',
                            storages: Array.isArray(msg.storages) ? msg.storages : []
                        })
                        return
                    }

                    if (msg.event === 'progress') {
                        this.safeSend(win, 'mtp:progress', msg)
                        return
                    }

                    if (msg.event === 'error' && !isReady) {
                        reject(new Error(msg.message || 'Ошибка подключения к устройству'))
                        return
                    }

                    if (this.activeCommand) {
                        const current = this.activeCommand
                        this.activeCommand = null

                        if (msg.event === 'error') {
                            current.reject(new Error(msg.message || 'Ошибка операции MTP'))
                        } else if (msg.event === 'canceled') {
                            current.reject(new Error('CANCELED'))
                        } else {
                            current.resolve(msg)
                        }
                        this.processNext()
                    }
                } catch {
                    // ignore
                }
            })

            child.on('exit', () => {
                this.proc = null
                this.flushQueueWithError('Соединение с телефоном прервано')
                this.safeSend(win, 'mtp:disconnected')
                if (!isReady) {
                    reject(new Error('Процесс mtp-bridge завершился до подключения'))
                }
            })

            child.on('error', (err) => {
                this.proc = null
                this.flushQueueWithError(err.message)
                if (!isReady) reject(err)
            })
        })
    }

    public disconnect(): void {
        this.flushQueueWithError('Отключено пользователем')
        this.thumbCache.clear()
        if (this.proc) {
            try {
                this.proc.stdin.write('quit\n')
                this.proc.kill('SIGKILL')
            } catch {
                // ignore
            }
            this.proc = null
        }
    }


    private sendCommand(cmd: string): Promise<any> {
        if (!this.proc) {
            return Promise.reject(new Error('Телефон не подключён'))
        }
        return new Promise((resolve, reject) => {
            this.queue.push({ cmd, resolve, reject })
            this.processNext()
        })
    }

    public async listDir(parentId = 0, storageId?: number): Promise<MtpItem[]> {
        const cmd = storageId ? `ls ${parentId} ${storageId}` : `ls ${parentId}`
        const res = await this.sendCommand(cmd)
        const items: MtpItem[] = res.items || []
        return items.sort((a, b) => {
            if (a.isDir !== b.isDir) return a.isDir ? -1 : 1
            return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
        })
    }

    public async downloadFile(id: number, destPath: string, fileSize = 0): Promise<void> {
        await this.sendCommand(`get ${id} "${destPath}" ${fileSize}`)
    }

    public async uploadFile(srcPath: string, parentId = 0, storageId?: number): Promise<void> {
        const cmd = storageId ? `put "${srcPath}" ${parentId} ${storageId}` : `put "${srcPath}" ${parentId}`
        await this.sendCommand(cmd)
    }

    public async createFolder(name: string, parentId = 0, storageId?: number): Promise<void> {
        const cmd = storageId ? `mkdir "${name}" ${parentId} ${storageId}` : `mkdir "${name}" ${parentId}`
        await this.sendCommand(cmd)
    }

    public async deleteObject(id: number): Promise<void> {
        await this.sendCommand(`rm ${id}`)
    }

    public async renameObject(id: number, newName: string): Promise<void> {
        await this.sendCommand(`rename ${id} "${newName}"`)
    }

    public async getThumbnail(id: number): Promise<string | null> {
        if (this.thumbCache.has(id)) {
            return this.thumbCache.get(id) ?? null
        }
        try {
            const res = await this.sendCommand(`thumb ${id}`)
            const dataUrl = res.data ? `data:image/jpeg;base64,${res.data}` : null
            this.thumbCache.set(id, dataUrl)
            return dataUrl
        } catch {
            return null
        }
    }

    private safeSend(win: BrowserWindow | null, channel: string, data?: unknown): void {
        if (!win || win.isDestroyed() || win.webContents.isDestroyed()) return
        if (data !== undefined) {
            win.webContents.send(channel, data)
        } else {
            win.webContents.send(channel)
        }
    }

    public cancelTransfer(): void {
        if (this.proc) {
            try {
                this.proc.stdin.write('cancel\n')
            } catch {
                // ignore
            }
        }
    }
}

export const mtpManager = new MtpManager()

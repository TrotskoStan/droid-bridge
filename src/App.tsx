import { useCallback, useRef, useState } from 'react'
import './App.scss'
import { EmptyState } from './components/EmptyState/EmptyState'
import { FileBrowser } from './components/FileBrowser/FileBrowser'
import { NameModal } from './components/NameModal/NameModal'
import { Sidebar } from './components/Sidebar/Sidebar'
import { StatusBar } from './components/StatusBar/StatusBar'
import { Toolbar } from './components/Toolbar/Toolbar'
import { TransferPanel } from './components/TransferPanel/TransferPanel'
import { useContextMenu } from './hooks/useContextMenu'
import { useMtpSession } from './hooks/useMtpSession'
import { useTransfer } from './hooks/useTransfer'
import type { ModalMode, MtpItem, ViewMode } from './types/mtp'

export function App() {
  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const [isDragOver, setIsDragOver] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [statusText, setStatusText] = useState('Готов к подключению')
  const [modalMode, setModalMode] = useState<ModalMode | null>(null)
  const [modalInput, setModalInput] = useState('')

  const resetTransferRef = useRef<() => void>(() => {})
  const refreshCurrentRef = useRef<() => Promise<void>>(async () => {})

  const handleDisconnected = useCallback(() => {
    resetTransferRef.current()
  }, [])

  const handleUploadComplete = useCallback(async () => {
    await refreshCurrentRef.current()
  }, [])

  const session = useMtpSession({
    onStatus: setStatusText,
    onError: setError,
    onDisconnected: handleDisconnected
  })

  const transfer = useTransfer({
    onStatus: setStatusText,
    onError: setError,
    onUploadComplete: handleUploadComplete
  })

  resetTransferRef.current = transfer.resetTransfer
  refreshCurrentRef.current = session.refreshCurrent

  const handleDelete = (target: MtpItem) => {
    if (transfer.busyTransfer) return
    const ok = window.confirm(`Удалить «${target.name}» с телефона?`)
    if (!ok) return
    session.removeItem(target.id)
  }

  useContextMenu({
    download: (item) => {
      session.setSelectedId(item.id)
      transfer.downloadItem(item)
    },
    rename: (item) => {
      session.setSelectedId(item.id)
      setModalInput(item.name)
      setModalMode('rename')
    },
    delete: (item) => {
      session.setSelectedId(item.id)
      handleDelete(item)
    }
  })

  const handleOpenItem = (item: MtpItem) => {
    if (item.isDir) {
      session.openFolder(item.id, [
        ...session.crumbs,
        { id: item.id, name: item.name }
      ])
    } else {
      transfer.downloadItem(item)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragOver(false)
    if (!session.device) return
    transfer.uploadDroppedFiles(
      Array.from(e.dataTransfer.files),
      session.currentFolderId,
      session.activeStorageId
    )
  }

  const handleModalSubmit = (name: string) => {
    const mode = modalMode
    setModalMode(null)
    if (mode === 'mkdir') {
      session.createFolder(name)
    } else if (mode === 'rename' && session.selectedItem) {
      session.renameItem(session.selectedItem.id, name)
    }
  }

  return (
    <div className="finder-app">
      <Sidebar
        device={session.device}
        activeStorage={session.activeStorage}
        activeStorageId={session.activeStorageId}
        quickDirs={session.quickDirs}
        rootCrumbName={session.crumbs[0]?.name || 'Память'}
        onConnect={session.connect}
        onSelectStorage={session.selectStorage}
        onOpenFolder={(folderId, nextCrumbs) =>
          session.openFolder(folderId, nextCrumbs)
        }
      />

      <main
        className={`main-area ${isDragOver ? 'drag-over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          if (session.device) setIsDragOver(true)
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
      >
        <Toolbar
          connected={Boolean(session.device)}
          crumbs={session.crumbs}
          viewMode={viewMode}
          disabled={session.loading || transfer.busyTransfer}
          onBack={() => {
            const prev = session.crumbs.slice(0, -1)
            session.openFolder(prev[prev.length - 1].id, prev)
          }}
          onNavigateCrumb={(folderId, nextCrumbs) =>
            session.openFolder(folderId, nextCrumbs)
          }
          onChangeViewMode={setViewMode}
          onOpenNewFolder={() => {
            setModalInput('')
            setModalMode('mkdir')
          }}
          onUploadClick={() =>
            transfer.uploadViaDialog(
              session.currentFolderId,
              session.activeStorageId
            )
          }
          onConnect={session.connect}
        />

        {!session.device ? (
          <EmptyState
            loading={session.loading}
            error={error}
            onConnect={session.connect}
          />
        ) : (
          <FileBrowser
            items={session.items}
            viewMode={viewMode}
            selectedId={session.selectedId}
            error={error}
            onSelect={session.setSelectedId}
            onOpen={handleOpenItem}
            onContextMenu={(item) => window.mtp.showContextMenu(item)}
          />
        )}

        {transfer.transferState && (
          <TransferPanel
            transfer={transfer.transferState}
            onCancel={transfer.cancelTransfer}
          />
        )}

        <StatusBar
          statusText={statusText}
          deviceModel={session.device?.model}
        />
      </main>

      {modalMode && (
        <NameModal
          mode={modalMode}
          value={modalInput}
          onChange={setModalInput}
          onSubmit={handleModalSubmit}
          onClose={() => setModalMode(null)}
        />
      )}
    </div>
  )
}

export default App

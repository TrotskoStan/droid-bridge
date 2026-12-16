import { useCallback, useEffect, useRef, useState } from 'react'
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
import { useSelection } from './hooks/useSelection'
import { useTransfer } from './hooks/useTransfer'
import type { ModalMode, MtpItem, ViewMode } from './types/mtp'

export function App() {
  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const [isDragOver, setIsDragOver] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [statusText, setStatusText] = useState('Готов к подключению')
  const [modalMode, setModalMode] = useState<ModalMode | null>(null)
  const [modalInput, setModalInput] = useState('')
  const [renameTarget, setRenameTarget] = useState<MtpItem | null>(null)
  const [clipboardItems, setClipboardItems] = useState<MtpItem[]>([])

  const resetTransferRef = useRef<() => void>(() => { })
  const refreshCurrentRef = useRef<() => Promise<void>>(async () => { })

  const handleDisconnected = useCallback(() => {
    resetTransferRef.current()
    setClipboardItems([])
  }, [])

  const handleUploadComplete = useCallback(async () => {
    await refreshCurrentRef.current()
  }, [])

  const session = useMtpSession({
    onStatus: setStatusText,
    onError: setError,
    onDisconnected: handleDisconnected
  })

  const selection = useSelection(session.items)

  const transfer = useTransfer({
    onStatus: setStatusText,
    onError: setError,
    onUploadComplete: handleUploadComplete
  })

  resetTransferRef.current = transfer.resetTransfer
  refreshCurrentRef.current = session.refreshCurrent

  useEffect(() => {
    selection.clearSelection()
  }, [session.currentFolderId, session.activeStorageId, selection.clearSelection])

  const copyItems = useCallback((targets: MtpItem[]) => {
    const files = targets.filter((item) => !item.isDir)
    if (files.length === 0) return
    setClipboardItems(files)
    setStatusText(
      files.length === 1
        ? `Скопировано: ${files[0].name}`
        : `Скопировано файлов: ${files.length}`
    )
  }, [])

  const handlePaste = useCallback(() => {
    if (!session.device || clipboardItems.length === 0) return
    transfer.pasteItems(
      clipboardItems,
      session.currentFolderId,
      session.activeStorageId
    )
  }, [
    clipboardItems,
    session.activeStorageId,
    session.currentFolderId,
    session.device,
    transfer
  ])

  const handleDelete = async (targets: MtpItem[]) => {
    if (transfer.busyTransfer || targets.length === 0) return
    const message =
      targets.length === 1
        ? `Удалить «${targets[0].name}» с телефона?`
        : `Удалить выбранные объекты (${targets.length}) с телефона?`
    if (!window.confirm(message)) return

    for (const target of targets) {
      await session.removeItem(target.id)
    }
    selection.clearSelection()
  }

  const getTargetsForItem = (item: MtpItem): MtpItem[] => {
    if (selection.selectedSet.has(item.id) && selection.selectedItems.length > 0) {
      return selection.selectedItems
    }
    return [item]
  }

  useContextMenu({
    download: (item) => {
      transfer.downloadItems(getTargetsForItem(item))
    },
    copy: (item) => {
      copyItems(getTargetsForItem(item))
    },
    paste: () => {
      handlePaste()
    },
    rename: (item) => {
      selection.selectSingle(item.id)
      setRenameTarget(item)
      setModalInput(item.name)
      setModalMode('rename')
    },
    delete: (item) => {
      handleDelete(getTargetsForItem(item))
    }
  })


  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return
      }
      if (!session.device || modalMode) return

      const isMod = e.metaKey || e.ctrlKey
      if (!isMod) return

      const key = e.key.toLowerCase()
      if (key === 'a') {
        e.preventDefault()
        selection.selectAll()
      } else if (key === 'c' && selection.selectedItems.length > 0) {
        e.preventDefault()
        copyItems(selection.selectedItems)
      } else if (key === 'v' && clipboardItems.length > 0) {
        e.preventDefault()
        handlePaste()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [clipboardItems.length, copyItems, handlePaste, modalMode, selection, session.device])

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

  const handleContextMenu = (item: MtpItem) => {
    const nextCount = selection.selectedSet.has(item.id)
      ? selection.selectedItems.length
      : 1
    selection.ensureContextSelection(item.id)
    window.mtp.showContextMenu(item, {
      hasClipboard: clipboardItems.length > 0,
      selectedCount: nextCount
    })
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
    } else if (mode === 'rename' && renameTarget) {
      session.renameItem(renameTarget.id, name)
      setRenameTarget(null)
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
            setRenameTarget(null)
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
            selectedSet={selection.selectedSet}
            error={error}
            onSelectItem={selection.handleItemClick}
            onClearSelection={selection.clearSelection}
            onOpen={handleOpenItem}
            onContextMenu={handleContextMenu}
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

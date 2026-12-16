import { useEffect, useRef } from 'react'
import type { MenuAction, MtpItem } from '../types/mtp'

type ContextMenuHandlers = Record<MenuAction, (item: MtpItem) => void>

export function useContextMenu(handlers: ContextMenuHandlers): void {
  const handlersRef = useRef(handlers)
  handlersRef.current = handlers

  useEffect(() => {
    return window.mtp.onMenuAction(({ action, item }) => {
      handlersRef.current[action]?.(item)
    })
  }, [])
}

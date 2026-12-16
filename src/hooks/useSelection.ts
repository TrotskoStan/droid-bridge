import { useCallback, useMemo, useRef, useState } from 'react'
import type { MtpItem } from '../types/mtp'

export interface SelectionModifiers {
  metaKey?: boolean
  ctrlKey?: boolean
  shiftKey?: boolean
}

export function useSelection(items: MtpItem[]) {
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const anchorIdRef = useRef<number | null>(null)

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])

  const selectedItems = useMemo(
    () => items.filter((item) => selectedSet.has(item.id)),
    [items, selectedSet]
  )

  const primaryItem = selectedItems[0] ?? null

  const clearSelection = useCallback(() => {
    setSelectedIds([])
    anchorIdRef.current = null
  }, [])

  const selectSingle = useCallback((id: number) => {
    setSelectedIds([id])
    anchorIdRef.current = id
  }, [])

  const selectAll = useCallback(() => {
    setSelectedIds(items.map((i) => i.id))
    if (items.length > 0 && anchorIdRef.current === null) {
      anchorIdRef.current = items[0].id
    }
  }, [items])

  const handleItemClick = useCallback(
    (id: number, modifiers: SelectionModifiers = {}) => {
      const isToggle = Boolean(modifiers.metaKey || modifiers.ctrlKey)
      const isRange = Boolean(modifiers.shiftKey)

      if (isRange && anchorIdRef.current !== null) {
        const anchorIdx = items.findIndex((i) => i.id === anchorIdRef.current)
        const targetIdx = items.findIndex((i) => i.id === id)

        if (anchorIdx !== -1 && targetIdx !== -1) {
          const [start, end] =
            anchorIdx <= targetIdx
              ? [anchorIdx, targetIdx]
              : [targetIdx, anchorIdx]
          const rangeIds = items.slice(start, end + 1).map((i) => i.id)
          setSelectedIds(rangeIds)
          return
        }
      }

      if (isToggle) {
        anchorIdRef.current = id
        setSelectedIds((prev) =>
          prev.includes(id)
            ? prev.filter((itemId) => itemId !== id)
            : [...prev, id]
        )
        return
      }

      setSelectedIds([id])
      anchorIdRef.current = id
    },
    [items]
  )

  const ensureContextSelection = useCallback(
    (id: number) => {
      if (!selectedSet.has(id)) {
        setSelectedIds([id])
        anchorIdRef.current = id
      }
    },
    [selectedSet]
  )

  return {
    selectedIds,
    selectedSet,
    selectedItems,
    primaryItem,
    clearSelection,
    selectSingle,
    selectAll,
    handleItemClick,
    ensureContextSelection
  }
}

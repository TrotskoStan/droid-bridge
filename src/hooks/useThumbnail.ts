import { useEffect, useRef, useState } from 'react'
import { MEDIA_EXT } from '../constants/files'
import type { MtpItem } from '../types/mtp'

const thumbCache = new Map<number, string>()

export function clearThumbnailCache(id?: number): void {
  if (id !== undefined) {
    thumbCache.delete(id)
    return
  }
  thumbCache.clear()
}

export function useThumbnail<T extends HTMLElement>(item: MtpItem) {
  const [thumbUrl, setThumbUrl] = useState<string | null>(
    () => thumbCache.get(item.id) ?? null
  )
  const ref = useRef<T | null>(null)
  const requestedRef = useRef(thumbCache.has(item.id))

  useEffect(() => {
    const cached = thumbCache.get(item.id) ?? null
    setThumbUrl(cached)
    requestedRef.current = cached !== null
  }, [item.id])

  useEffect(() => {
    if (item.isDir || !MEDIA_EXT.test(item.name) || requestedRef.current) return
    const el = ref.current
    if (!el) return

    let active = true
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !requestedRef.current) {
          requestedRef.current = true
          observer.disconnect()
          window.mtp.thumb(item.id).then((url) => {
            if (!url) return
            thumbCache.set(item.id, url)
            if (active) setThumbUrl(url)
          })
        }
      },
      { rootMargin: '160px' }
    )

    observer.observe(el)
    return () => {
      active = false
      observer.disconnect()
    }
  }, [item.id, item.isDir, item.name])

  return { thumbUrl, ref }
}

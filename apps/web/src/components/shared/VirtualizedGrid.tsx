import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import LoadingSpinner from './LoadingSpinner'

const MIN_CARD_WIDTH = 180
const ROW_HEIGHT = 280
const GAP = 16

interface VirtualizedGridProps<T> {
  items: T[]
  renderCard: (item: T) => ReactNode
  getKey: (item: T) => number | string
  loading?: boolean
  emptyMessage: string
}

export default function VirtualizedGrid<T>({ items, renderCard, getKey, loading, emptyMessage }: VirtualizedGridProps<T>) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [containerWidth, setContainerWidth] = useState(0)

  useEffect(() => {
    if (!scrollRef.current) return
    const observer = new ResizeObserver((entries) => setContainerWidth(entries[0].contentRect.width))
    observer.observe(scrollRef.current)
    return () => observer.disconnect()
  }, [])

  const columnCount = Math.max(1, Math.floor(containerWidth / MIN_CARD_WIDTH))

  const rows = useMemo(() => {
    const out: T[][] = []
    for (let i = 0; i < items.length; i += columnCount) out.push(items.slice(i, i + columnCount))
    return out
  }, [items, columnCount])

  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    // ROW_HEIGHT is only an initial guess for the very first paint —
    // `measureElement` below (wired onto each rendered row) replaces it with
    // the row's real rendered height once measured. Without that, every row
    // stays pinned to this static estimate forever, and any row whose actual
    // content is taller (a poster's aspect ratio, a wrapped title, a card
    // with one more line of text than its neighbor) creeps into the next
    // row's space — which is what "overlapping cards" actually was.
    estimateSize: () => ROW_HEIGHT + GAP,
    overscan: 3,
  })

  // The scroll container is always rendered (loading/empty states render
  // *inside* it, not as separate early-return trees) so its ref is reliably
  // attached on first mount — the ResizeObserver effect above only ever runs
  // once, and needs scrollRef.current to already point at a real element by
  // then. Without this, containerWidth never updates off its initial 0,
  // columnCount stays permanently clamped to 1, and rows are positioned by an
  // estimated height that no longer matches a card stretched to 100% width.
  return (
    <div ref={scrollRef} className="overflow-y-auto h-full p-4">
      {loading ? (
        <div className="flex items-center justify-center h-full">
          <LoadingSpinner size={32} />
        </div>
      ) : items.length === 0 ? (
        <div className="flex items-center justify-center h-full text-muted text-sm">{emptyMessage}</div>
      ) : (
        <div style={{ height: rowVirtualizer.getTotalSize(), position: 'relative' }}>
          {rowVirtualizer.getVirtualItems().map((virtualRow) => (
            <div
              key={virtualRow.key}
              data-index={virtualRow.index}
              ref={rowVirtualizer.measureElement}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                transform: `translateY(${virtualRow.start}px)`,
                display: 'grid',
                // minmax(0, 1fr), not bare 1fr — a grid item's default
                // min-width: auto lets its content's intrinsic size (here,
                // the poster <img>) push that column wider than its fair
                // share regardless of the 1fr track sizing. minmax(0, 1fr)
                // removes that implicit minimum so every column is actually
                // forced to share the row equally — this was the cause of
                // some cards rendering much larger than their row-mates.
                gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
                gap: GAP,
              }}
            >
              {rows[virtualRow.index].map((item) => (
                <div key={getKey(item)}>{renderCard(item)}</div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

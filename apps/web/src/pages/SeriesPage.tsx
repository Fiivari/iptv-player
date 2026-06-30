import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import client from '../api/client'
import { useSeriesStore } from '../store/seriesStore'
import VirtualizedGrid from '../components/shared/VirtualizedGrid'
import SeriesCard from '../components/series/SeriesCard'
import ErrorMessage from '../components/shared/ErrorMessage'
import type { Series } from '../types/iptv'

export default function SeriesPage() {
  const {
    setItems,
    setCategories,
    filteredItems,
    categories,
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    setSearchQuery,
  } = useSeriesStore()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      try {
        const [seriesRes, catRes] = await Promise.all([
          client.get<Series[]>('/series'),
          client.get<string[]>('/series/categories'),
        ])
        setItems(seriesRes.data)
        setCategories(catRes.data)
      } catch {
        setError('Failed to load series.')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [setItems, setCategories])

  return (
    <div className="flex flex-col h-full">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 border-b border-border">
        <div className="relative flex-1 sm:max-w-sm">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search series..."
            className="w-full bg-bg-elevated border border-border rounded-lg pl-9 pr-4 py-2 text-sm text-white placeholder-muted focus:outline-none focus:border-accent transition-colors"
          />
        </div>
        {categories.length > 0 && (
          <select
            value={selectedCategory ?? ''}
            onChange={(e) => setSelectedCategory(e.target.value || null)}
            className="bg-bg-elevated border border-border rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-accent transition-colors"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        )}
      </div>
      {error ? (
        <div className="p-4">
          <ErrorMessage message={error} />
        </div>
      ) : (
        <VirtualizedGrid
          items={filteredItems()}
          renderCard={(series) => <SeriesCard series={series} />}
          getKey={(series) => series.id}
          loading={loading}
          emptyMessage="No series found"
        />
      )}
    </div>
  )
}

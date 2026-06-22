import { Search } from 'lucide-react'
import { usePlaylistStore } from '../../store/playlistStore'

export default function SearchBar() {
  const { searchQuery, setSearchQuery } = usePlaylistStore()

  return (
    <div className="relative">
      <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
      <input
        type="text"
        placeholder="Search channels..."
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        className="w-full bg-bg-elevated border border-border rounded-lg pl-9 pr-4 py-2 text-sm text-white placeholder-muted focus:outline-none focus:border-accent transition-colors"
      />
    </div>
  )
}

import { Menu, Tv } from 'lucide-react'
import { useUiStore } from '../../store/uiStore'
import SearchBar from '../shared/SearchBar'

export default function TopBar() {
  const toggleSidebar = useUiStore((s) => s.toggleSidebar)

  return (
    <header className="h-14 bg-bg-surface border-b border-border flex items-center gap-4 px-4 shrink-0">
      <button
        onClick={toggleSidebar}
        className="text-muted hover:text-white transition-colors"
        aria-label="Toggle sidebar"
      >
        <Menu size={20} />
      </button>

      <div className="flex items-center gap-2 text-accent font-semibold">
        <Tv size={20} />
        <span>IPTV Player</span>
      </div>

      <div className="flex-1 max-w-md mx-auto">
        <SearchBar />
      </div>
    </header>
  )
}

import { NavLink } from 'react-router-dom'
import { Tv, Film, Library, Heart, Clock, Settings } from 'lucide-react'
import { usePlaylistStore } from '../../store/playlistStore'

const navItems = [
  { to: '/live', icon: Tv, label: 'Live TV' },
  { to: '/movies', icon: Film, label: 'Movies' },
  { to: '/series', icon: Library, label: 'Series' },
  { to: '/favorites', icon: Heart, label: 'Favorites' },
  { to: '/history', icon: Clock, label: 'History' },
]

export default function Sidebar() {
  const { groups, selectedGroup, setSelectedGroup } = usePlaylistStore()

  return (
    <aside className="w-56 bg-bg-surface border-r border-border flex flex-col h-full overflow-hidden shrink-0">
      <nav className="p-3 space-y-1">
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                isActive
                  ? 'bg-accent text-white'
                  : 'text-muted hover:text-white hover:bg-bg-elevated'
              }`
            }
          >
            <Icon size={18} />
            {label}
          </NavLink>
        ))}
      </nav>

      {groups.length > 0 && (
        <div className="flex-1 overflow-y-auto border-t border-border mt-2 pt-2 px-3">
          <p className="text-xs text-muted uppercase tracking-wider mb-2 px-3">Groups</p>
          <button
            onClick={() => setSelectedGroup(null)}
            className={`w-full text-left px-3 py-1.5 rounded text-sm truncate transition-colors ${
              selectedGroup === null
                ? 'text-accent font-medium'
                : 'text-muted hover:text-white'
            }`}
          >
            All Channels
          </button>
          {groups.map((group) => (
            <button
              key={group}
              onClick={() => setSelectedGroup(group)}
              className={`w-full text-left px-3 py-1.5 rounded text-sm truncate transition-colors ${
                selectedGroup === group
                  ? 'text-accent font-medium'
                  : 'text-muted hover:text-white'
              }`}
            >
              {group}
            </button>
          ))}
        </div>
      )}

      <div className="p-3 border-t border-border mt-auto">
        <NavLink
          to="/settings"
          className={({ isActive }) =>
            `flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
              isActive
                ? 'bg-accent text-white'
                : 'text-muted hover:text-white hover:bg-bg-elevated'
            }`
          }
        >
          <Settings size={18} />
          Settings
        </NavLink>
      </div>
    </aside>
  )
}

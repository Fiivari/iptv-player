import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { Episode } from '../../types/iptv'
import EpisodeRow from './EpisodeRow'

interface SeasonAccordionProps {
  season: number
  episodes: Episode[]
  defaultOpen?: boolean
}

export default function SeasonAccordion({ season, episodes, defaultOpen = false }: SeasonAccordionProps) {
  const [open, setOpen] = useState(defaultOpen)

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-4 py-3 bg-bg-surface hover:bg-bg-elevated transition-colors"
      >
        <span className="text-sm font-medium text-white">
          Season {season} <span className="text-muted font-normal">({episodes.length} episodes)</span>
        </span>
        <ChevronDown size={16} className={`text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="p-2 space-y-0.5">
          {episodes.map((episode) => (
            <EpisodeRow key={episode.id} episode={episode} />
          ))}
        </div>
      )}
    </div>
  )
}

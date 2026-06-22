import { create } from 'zustand'
import type { Channel, Source } from '../types/iptv'

interface PlaylistState {
  sources: Source[]
  channels: Channel[]
  groups: string[]
  selectedGroup: string | null
  searchQuery: string
  setSources: (sources: Source[]) => void
  setChannels: (channels: Channel[]) => void
  setGroups: (groups: string[]) => void
  setSelectedGroup: (group: string | null) => void
  setSearchQuery: (query: string) => void
  filteredChannels: () => Channel[]
}

export const usePlaylistStore = create<PlaylistState>((set, get) => ({
  sources: [],
  channels: [],
  groups: [],
  selectedGroup: null,
  searchQuery: '',
  setSources: (sources) => set({ sources }),
  setChannels: (channels) => set({ channels }),
  setGroups: (groups) => set({ groups }),
  setSelectedGroup: (selectedGroup) => set({ selectedGroup }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  filteredChannels: () => {
    const { channels, selectedGroup, searchQuery } = get()
    return channels.filter((ch) => {
      const matchesGroup = selectedGroup ? ch.group_title === selectedGroup : true
      const matchesSearch = searchQuery
        ? ch.name.toLowerCase().includes(searchQuery.toLowerCase())
        : true
      return matchesGroup && matchesSearch
    })
  },
}))

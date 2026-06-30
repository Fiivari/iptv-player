import { create } from 'zustand'
import type { Vod } from '../types/iptv'

interface VodState {
  items: Vod[]
  categories: string[]
  selectedCategory: string | null
  searchQuery: string
  setItems: (items: Vod[]) => void
  setCategories: (categories: string[]) => void
  setSelectedCategory: (category: string | null) => void
  setSearchQuery: (query: string) => void
  filteredItems: () => Vod[]
}

export const useVodStore = create<VodState>((set, get) => ({
  items: [],
  categories: [],
  selectedCategory: null,
  searchQuery: '',
  setItems: (items) => set({ items }),
  setCategories: (categories) => set({ categories }),
  setSelectedCategory: (selectedCategory) => set({ selectedCategory }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  filteredItems: () => {
    const { items, selectedCategory, searchQuery } = get()
    return items.filter((v) => {
      const matchesCategory = selectedCategory ? v.category === selectedCategory : true
      const matchesSearch = searchQuery ? v.title.toLowerCase().includes(searchQuery.toLowerCase()) : true
      return matchesCategory && matchesSearch
    })
  },
}))

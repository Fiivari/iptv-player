import { create } from 'zustand'
import type { Series } from '../types/iptv'

interface SeriesState {
  items: Series[]
  categories: string[]
  selectedCategory: string | null
  searchQuery: string
  setItems: (items: Series[]) => void
  setCategories: (categories: string[]) => void
  setSelectedCategory: (category: string | null) => void
  setSearchQuery: (query: string) => void
  filteredItems: () => Series[]
}

export const useSeriesStore = create<SeriesState>((set, get) => ({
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
    return items.filter((s) => {
      const matchesCategory = selectedCategory ? s.category === selectedCategory : true
      const matchesSearch = searchQuery ? s.title.toLowerCase().includes(searchQuery.toLowerCase()) : true
      return matchesCategory && matchesSearch
    })
  },
}))

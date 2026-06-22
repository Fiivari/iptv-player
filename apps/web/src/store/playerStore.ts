import { create } from 'zustand'
import type { Channel } from '../types/iptv'

interface PlayerState {
  currentChannel: Channel | null
  isPlaying: boolean
  volume: number
  isMuted: boolean
  bufferingState: 'idle' | 'buffering' | 'playing' | 'error'
  setCurrentChannel: (channel: Channel) => void
  clearCurrentChannel: () => void
  setBufferingState: (state: PlayerState['bufferingState']) => void
  setVolume: (volume: number) => void
  toggleMute: () => void
}

export const usePlayerStore = create<PlayerState>((set) => ({
  currentChannel: null,
  isPlaying: false,
  volume: 1,
  isMuted: false,
  bufferingState: 'idle',
  setCurrentChannel: (channel) => set({ currentChannel: channel, bufferingState: 'buffering' }),
  clearCurrentChannel: () => set({ currentChannel: null, bufferingState: 'idle' }),
  setBufferingState: (bufferingState) => set({ bufferingState }),
  setVolume: (volume) => set({ volume }),
  toggleMute: () => set((s) => ({ isMuted: !s.isMuted })),
}))

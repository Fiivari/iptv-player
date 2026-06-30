import { create } from 'zustand'
import type { Channel, Vod, Episode } from '../types/iptv'

interface PlayerState {
  currentChannel: Channel | null
  currentVod: Vod | null
  currentEpisode: Episode | null
  isPlaying: boolean
  volume: number
  isMuted: boolean
  bufferingState: 'idle' | 'buffering' | 'playing' | 'error'
  setCurrentChannel: (channel: Channel) => void
  setCurrentVod: (vod: Vod) => void
  setCurrentEpisode: (episode: Episode) => void
  clearCurrentChannel: () => void
  clearPlayback: () => void
  setBufferingState: (state: PlayerState['bufferingState']) => void
  setVolume: (volume: number) => void
  toggleMute: () => void
}

export const usePlayerStore = create<PlayerState>((set) => ({
  currentChannel: null,
  currentVod: null,
  currentEpisode: null,
  isPlaying: false,
  volume: 1,
  isMuted: false,
  bufferingState: 'idle',
  // Each setter nulls out the other two "currently playing" fields — without
  // this, navigating between content types (e.g. live channel -> movie) would
  // leave a stale currentChannel non-null alongside the new currentVod.
  setCurrentChannel: (channel) =>
    set({ currentChannel: channel, currentVod: null, currentEpisode: null, bufferingState: 'buffering' }),
  setCurrentVod: (vod) =>
    set({ currentVod: vod, currentChannel: null, currentEpisode: null, bufferingState: 'buffering' }),
  setCurrentEpisode: (episode) =>
    set({ currentEpisode: episode, currentChannel: null, currentVod: null, bufferingState: 'buffering' }),
  clearCurrentChannel: () => set({ currentChannel: null, bufferingState: 'idle' }),
  clearPlayback: () => set({ currentChannel: null, currentVod: null, currentEpisode: null, bufferingState: 'idle' }),
  setBufferingState: (bufferingState) => set({ bufferingState }),
  setVolume: (volume) => set({ volume }),
  toggleMute: () => set((s) => ({ isMuted: !s.isMuted })),
}))

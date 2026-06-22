import { usePlaylistStore } from '../../store/playlistStore'
import ChannelCard from './ChannelCard'
import LoadingSpinner from '../shared/LoadingSpinner'

interface ChannelListProps {
  loading?: boolean
}

export default function ChannelList({ loading = false }: ChannelListProps) {
  const { filteredChannels } = usePlaylistStore()
  const channels = filteredChannels()

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <LoadingSpinner size={32} />
      </div>
    )
  }

  if (channels.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-muted text-sm">
        No channels found
      </div>
    )
  }

  return (
    <div className="overflow-y-auto h-full p-2 space-y-0.5">
      {channels.map((channel) => (
        <ChannelCard key={channel.id} channel={channel} />
      ))}
    </div>
  )
}

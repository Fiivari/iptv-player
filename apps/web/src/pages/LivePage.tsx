import { useEffect, useState } from 'react'
import ChannelList from '../components/channels/ChannelList'
import VideoPlayer from '../components/player/VideoPlayer'
import { usePlaylistStore } from '../store/playlistStore'
import { usePlayerStore } from '../store/playerStore'
import client from '../api/client'

export default function LivePage() {
  const { setChannels, setGroups } = usePlaylistStore()
  const { currentChannel } = usePlayerStore()
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      try {
        const [channelsRes, groupsRes] = await Promise.all([
          client.get('/channels'),
          client.get('/groups'),
        ])
        setChannels(channelsRes.data)
        setGroups(groupsRes.data)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [setChannels, setGroups])

  const streamUrl = currentChannel
    ? `/proxy/stream/channel/${currentChannel.id}`
    : null

  return (
    <div className="flex h-full overflow-hidden">
      <div className="w-72 shrink-0 border-r border-border flex flex-col">
        <ChannelList loading={loading} />
      </div>
      <div className="flex-1 flex flex-col">
        <div className="flex-1">
          <VideoPlayer streamUrl={streamUrl} />
        </div>
        {currentChannel && (
          <div className="h-12 border-t border-border bg-bg-surface flex items-center px-4 gap-3">
            <span className="w-2 h-2 rounded-full bg-live animate-pulse" />
            <span className="text-sm font-medium">{currentChannel.name}</span>
            {currentChannel.group_title && (
              <span className="text-xs text-muted">{currentChannel.group_title}</span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Trash2, RefreshCw, Plus, LogOut } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import client from '../api/client'
import type { Source } from '../types/iptv'
import LoadingSpinner from '../components/shared/LoadingSpinner'
import { usePlayerStore } from '../store/playerStore'
import { usePlaylistStore } from '../store/playlistStore'
import { useAuthStore } from '../store/authStore'

export default function SettingsPage() {
  const navigate = useNavigate()
  const [sources, setSources] = useState<Source[]>([])
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState<number | null>(null)
  const clearCurrentChannel = usePlayerStore((s) => s.clearCurrentChannel)
  const { setChannels, setGroups } = usePlaylistStore()
  const clearToken = useAuthStore((s) => s.clearToken)

  useEffect(() => {
    client.get<Source[]>('/sources').then((r) => {
      setSources(r.data)
      setLoading(false)
    })
  }, [])

  async function handleSync(id: number) {
    setSyncing(id)
    try {
      // See SetupPage's note — a real provider's full catalog can take
      // longer to fetch + parse than client.ts's default 30s timeout.
      await client.post(`/sources/${id}/sync`, undefined, { timeout: 150_000 })
    } finally {
      setSyncing(null)
    }
  }

  async function handleDelete(id: number) {
    await client.delete(`/sources/${id}`)
    const remaining = sources.filter((src) => src.id !== id)
    setSources(remaining)

    // Clear player state so hls.js stops requesting deleted channel IDs
    clearCurrentChannel()
    setChannels([])
    setGroups([])

    if (remaining.length === 0) {
      navigate('/setup')
    }
  }

  function handleSwitchAccount() {
    clearToken()
    navigate('/setup')
  }

  return (
    <div className="p-8 max-w-2xl">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-semibold">Settings</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/setup')}
            className="flex items-center gap-2 bg-accent hover:bg-accent-hover text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
          >
            <Plus size={16} />
            Add Source
          </button>
          <button
            onClick={handleSwitchAccount}
            className="flex items-center gap-2 bg-bg-surface border border-border hover:border-red-400/50 hover:text-red-400 text-sm font-medium px-4 py-2 rounded-lg transition-colors"
          >
            <LogOut size={16} />
            Switch account
          </button>
        </div>
      </div>

      <section>
        <h2 className="text-sm text-muted uppercase tracking-wider mb-3">Playlist Sources</h2>
        {loading ? (
          <LoadingSpinner />
        ) : sources.length === 0 ? (
          <p className="text-muted text-sm">No sources yet.</p>
        ) : (
          <div className="space-y-3">
            {sources.map((src) => (
              <div
                key={src.id}
                className="bg-bg-surface border border-border rounded-lg p-4 flex items-center gap-4"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{src.name}</p>
                  <p className="text-xs text-muted truncate uppercase">{src.type}</p>
                  {src.last_synced && (
                    <p className="text-xs text-muted mt-0.5">
                      Synced {new Date(src.last_synced * 1000).toLocaleString()}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => handleSync(src.id)}
                  disabled={syncing === src.id}
                  className="p-2 text-muted hover:text-white transition-colors"
                  title="Sync now"
                >
                  {syncing === src.id ? (
                    <LoadingSpinner size={16} />
                  ) : (
                    <RefreshCw size={16} />
                  )}
                </button>
                <button
                  onClick={() => handleDelete(src.id)}
                  className="p-2 text-muted hover:text-red-400 transition-colors"
                  title="Remove source"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

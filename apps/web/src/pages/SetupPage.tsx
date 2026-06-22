import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Tv, Link, Loader2 } from 'lucide-react'
import client from '../api/client'
import ErrorMessage from '../components/shared/ErrorMessage'

export default function SetupPage() {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [m3uUrl, setM3uUrl] = useState('')
  const [epgUrl, setEpgUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim() || !m3uUrl.trim()) return

    setLoading(true)
    setError(null)
    try {
      const { data } = await client.post('/sources', {
        name: name.trim(),
        type: 'm3u',
        m3u_url: m3uUrl.trim(),
        epg_url: epgUrl.trim() || undefined,
      })
      await client.post(`/sources/${data.id}/sync`)
      navigate('/live')
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to add source. Please check the URL.'
      setError(message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-bg-base flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-accent/10 border border-accent/20 mb-4">
            <Tv size={32} className="text-accent" />
          </div>
          <h1 className="text-2xl font-semibold text-white">IPTV Player</h1>
          <p className="text-muted mt-1 text-sm">Add your playlist to get started</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-muted mb-1.5">Playlist name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="My IPTV"
              required
              className="w-full bg-bg-surface border border-border rounded-lg px-4 py-2.5 text-sm text-white placeholder-muted focus:outline-none focus:border-accent transition-colors"
            />
          </div>

          <div>
            <label className="block text-sm text-muted mb-1.5">
              <span className="flex items-center gap-1.5">
                <Link size={14} />
                M3U Playlist URL
              </span>
            </label>
            <input
              type="url"
              value={m3uUrl}
              onChange={(e) => setM3uUrl(e.target.value)}
              placeholder="http://provider.com/playlist.m3u"
              required
              className="w-full bg-bg-surface border border-border rounded-lg px-4 py-2.5 text-sm text-white placeholder-muted focus:outline-none focus:border-accent transition-colors"
            />
          </div>

          <div>
            <label className="block text-sm text-muted mb-1.5">
              EPG URL{' '}
              <span className="text-xs text-muted/60">(optional)</span>
            </label>
            <input
              type="url"
              value={epgUrl}
              onChange={(e) => setEpgUrl(e.target.value)}
              placeholder="http://provider.com/epg.xml"
              className="w-full bg-bg-surface border border-border rounded-lg px-4 py-2.5 text-sm text-white placeholder-muted focus:outline-none focus:border-accent transition-colors"
            />
          </div>

          {error && <ErrorMessage message={error} />}

          <button
            type="submit"
            disabled={loading || !name.trim() || !m3uUrl.trim()}
            className="w-full bg-accent hover:bg-accent-hover disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-lg px-4 py-2.5 text-sm transition-colors flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Loading playlist...
              </>
            ) : (
              'Add Playlist'
            )}
          </button>
        </form>
      </div>
    </div>
  )
}

import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import { Tv, Link, Loader2 } from 'lucide-react'
import client from '../api/client'
import ErrorMessage from '../components/shared/ErrorMessage'
import { useAuthStore } from '../store/authStore'

function extractErrorMessage(err: unknown, fallback: string): string {
  return axios.isAxiosError(err) && typeof err.response?.data?.error === 'string'
    ? err.response.data.error
    : fallback
}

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
      const response = await client.post('/sources', {
        name: name.trim(),
        type: 'm3u',
        m3u_url: m3uUrl.trim(),
        epg_url: epgUrl.trim() || undefined,
      })
      const { data } = response
      const isNewSource = response.status === 201

      if (data.token) {
        useAuthStore.getState().setToken(data.token)
      }

      try {
        await client.post(`/sources/${data.id}/sync`)
      } catch (syncErr) {
        if (!isNewSource) {
          // Pre-existing account/source — a sync hiccup on login shouldn't
          // block entry. The user can retry from Settings.
          navigate('/live')
          return
        }
        // Newly created source whose validity is unproven — don't keep a
        // non-functional playlist around, and don't leave the user "signed
        // in" to an account whose only source doesn't work.
        await client.delete(`/sources/${data.id}`).catch(() => {})
        if (data.token) {
          useAuthStore.getState().clearToken()
        }
        setError(extractErrorMessage(syncErr, 'Could not load that playlist. Please check the URL and try again.'))
        return
      }

      navigate('/live')
    } catch (err: unknown) {
      setError(extractErrorMessage(err, 'Failed to add source. Please check the URL.'))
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
          <p className="text-muted mt-1 text-sm">
            Enter your IPTV credentials to sign in or create your account
          </p>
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

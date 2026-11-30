export type IntegrationProvider = 'spotify' | 'yandex'

export type IntegrationTrack = {
  title: string
  artist: string
  album: string
  duration: number
  url?: string
}

export type SpotifyEmbedRef = {
  kind: 'playlist' | 'track'
  id: string
}

export type EmbedRef = {
  provider: IntegrationProvider
  kind: 'playlist' | 'track'
  id: string
  owner?: string
  albumId?: string
}

const SPOTIFY_ID = /^[A-Za-z0-9]{22}$/
const YANDEX_HOSTS = ['music.yandex.ru', 'music.yandex.com', 'music.yandex.kz', 'music.yandex.by']

function text(value: unknown, max = 180): string {
  return String(value ?? '').trim().slice(0, max)
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? value as Record<string, unknown> : null
}

function spotifyIdFromUrl(raw: string, segment: 'playlist' | 'track'): string | null {
  try {
    const url = new URL(raw.trim())
    const host = url.hostname.toLowerCase().replace(/^www\./, '')
    if (host !== 'open.spotify.com') return null
    const match = url.pathname.match(new RegExp(`^/(?:embed/)?${segment}/([A-Za-z0-9]{22})/?$`))
    return match && SPOTIFY_ID.test(match[1]) ? match[1] : null
  } catch {
    return null
  }
}

export function parseSpotifyPlaylistUrl(raw: string): string | null {
  const uri = raw.trim().match(/^spotify:playlist:([A-Za-z0-9]{22})$/)
  if (uri) return uri[1]
  return spotifyIdFromUrl(raw, 'playlist')
}

export function parseSpotifyTrackUrl(raw: string): string | null {
  const uri = raw.trim().match(/^spotify:track:([A-Za-z0-9]{22})$/)
  if (uri) return uri[1]
  return spotifyIdFromUrl(raw, 'track')
}

export function parseSpotifyEmbedRef(value: unknown): SpotifyEmbedRef | null {
  const embed = parseEmbedRef(value)
  return embed?.provider === 'spotify' ? { kind: embed.kind, id: embed.id } : null
}

export function parseEmbedRef(value: unknown): EmbedRef | null {
  const raw = record(value)
  if (!raw || (raw.kind !== 'playlist' && raw.kind !== 'track')) return null
  const provider = raw.provider === 'spotify' || raw.provider === 'yandex'
    ? raw.provider
    : (typeof raw.id === 'string' && SPOTIFY_ID.test(raw.id) ? 'spotify' : null)
  if (!provider) return null
  if (provider === 'spotify') {
    const id = typeof raw.id === 'string' && SPOTIFY_ID.test(raw.id) ? raw.id : null
    return id ? { provider, kind: raw.kind, id } : null
  }
  const id = text(raw.id, 120)
  if (!id) return null
  const owner = text(raw.owner, 120) || undefined
  const albumId = text(raw.albumId, 120) || undefined
  if (raw.kind === 'playlist' && !owner) return null
  if (raw.kind === 'track' && !albumId) return null
  return { provider, kind: raw.kind, id, owner, albumId }
}

export type IntegrationVia = 'account' | 'server' | 'embed' | null

export type ImportSession = {
  provider: IntegrationProvider
  via: IntegrationVia
  tracks: IntegrationTrack[]
}

const SPOTIFY_WEB_URL = /^https:\/\/open\.spotify\.com\/(?:embed\/)?(?:track|playlist)\/[A-Za-z0-9]{22}(?:\?[^#]*)?(?:#.*)?$/
const YANDEX_WEB_URL = /^https:\/\/music\.yandex\.(?:ru|com|kz|by)\/(?:album\/[A-Za-z0-9_.-]+\/track\/[A-Za-z0-9_.-]+|users\/[A-Za-z0-9_.-]+\/playlists\/[A-Za-z0-9_.-]+|playlists\/[A-Za-z0-9_.-]+)\/?(?:\?[^#]*)?(?:#.*)?$/

function safeIntegrationUrl(value: string): string | undefined {
  return SPOTIFY_WEB_URL.test(value) || YANDEX_WEB_URL.test(value) ? value : undefined
}

export function sanitizeIntegrationTracks(value: unknown): IntegrationTrack[] {
  if (!Array.isArray(value)) return []
  const tracks: IntegrationTrack[] = []
  for (const item of value.slice(0, 100)) {
    const raw = record(item)
    if (!raw) continue
    const title = text(raw.title, 180)
    if (!title) continue
    const url = text(raw.url, 300)
    tracks.push({
      title,
      artist: text(raw.artist, 120),
      album: text(raw.album, 120),
      duration: Math.max(0, Math.min(86400, Math.round(Number(raw.duration) || 0))),
      url: safeIntegrationUrl(url),
    })
  }
  return tracks
}

export function sanitizeImportSession(value: unknown): ImportSession | null {
  const raw = record(value)
  if (!raw) return null
  const provider = raw.provider === 'spotify' || raw.provider === 'yandex' ? raw.provider : null
  if (!provider) return null
  const via = raw.via === 'account' || raw.via === 'server' || raw.via === 'embed' ? raw.via : null
  const tracks = sanitizeIntegrationTracks(raw.tracks)
  return tracks.length || via ? { provider, via, tracks } : null
}

export function parseYandexPlaylistUrl(raw: string): { uid: string; kind: string } | null {
  try {
    const url = new URL(raw.trim())
    const host = url.hostname.toLowerCase().replace(/^www\./, '')
    if (!YANDEX_HOSTS.includes(host)) return null
    const full = url.pathname.match(/^\/users\/([A-Za-z0-9_.-]+)\/playlists\/([A-Za-z0-9_.-]+)\/?$/)
    if (full) return { uid: full[1], kind: full[2] }
    const short = url.pathname.match(/^\/playlists\/([A-Za-z0-9_.-]+)\/?$/)
    if (short) return { uid: 'me', kind: short[1] }
    return null
  } catch {
    return null
  }
}

export function parseYandexTrackUrl(raw: string): { albumId: string; trackId: string } | null {
  try {
    const url = new URL(raw.trim())
    const host = url.hostname.toLowerCase().replace(/^www\./, '')
    if (!YANDEX_HOSTS.includes(host)) return null
    const match = url.pathname.match(/^\/album\/([A-Za-z0-9_.-]+)\/track\/([A-Za-z0-9_.-]+)\/?$/)
    if (match) return { albumId: match[1], trackId: match[2] }
    return null
  } catch {
    return null
  }
}

export function mapSpotifyTrack(json: unknown): IntegrationTrack | null {
  const raw = record(json)
  if (!raw) return null
  const title = text(raw.name)
  if (!title) return null
  const artists = Array.isArray(raw.artists)
    ? raw.artists.map(a => text(record(a)?.name, 80)).filter(Boolean)
    : []
  const album = record(raw.album)
  const urls = record(raw.external_urls)
  return {
    title,
    artist: artists.join(', ') || 'unknown artist',
    album: text(album?.name, 120),
    duration: Math.max(0, Math.round(Number(raw.duration_ms ?? 0) / 1000)),
    url: text(urls?.spotify, 300) || undefined,
  }
}

export function mapSpotifyPage(json: unknown): { next: string | null; tracks: IntegrationTrack[] } {
  const root = record(json)
  if (!root) return { next: null, tracks: [] }
  const items = Array.isArray(root.items) ? root.items : []
  const tracks: IntegrationTrack[] = []
  for (const item of items) {
    const wrapper = record(item)
    const track = mapSpotifyTrack(wrapper?.track)
    if (track) tracks.push(track)
  }
  return { next: typeof root.next === 'string' ? root.next : null, tracks }
}

export async function fetchSpotifyOEmbedTrack(trackId: string): Promise<IntegrationTrack | null> {
  const trackUrl = `https://open.spotify.com/track/${trackId}`
  const response = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(trackUrl)}`, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
  })
  if (!response.ok) return null
  const data = record(await response.json().catch(() => null))
  const title = text(data?.title, 180)
  if (!title) return null
  return { title, artist: 'unknown artist', album: '', duration: 0, url: trackUrl }
}

type SpotifyEmbedTrack = {
  uri?: unknown
  title?: unknown
  subtitle?: unknown
  duration?: unknown
}

export async function fetchSpotifyEmbedTracks(playlistId: string): Promise<IntegrationTrack[]> {
  const response = await fetch(`https://open.spotify.com/embed/playlist/${playlistId}`, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
  })
  if (!response.ok) throw new Error(`embed status ${response.status}`)
  const html = await response.text()
  const match = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/)
  if (!match) throw new Error('embed data missing')
  const data = JSON.parse(match[1]) as {
    props?: { pageProps?: { state?: { data?: { entity?: { trackList?: unknown[] } } } } }
  }
  const list = data.props?.pageProps?.state?.data?.entity?.trackList
  if (!Array.isArray(list)) throw new Error('embed track list missing')
  const tracks: IntegrationTrack[] = []
  for (const item of list) {
    const raw = record(item) as SpotifyEmbedTrack | null
    const title = text(raw?.title)
    if (!raw || !title) continue
    const trackId = String(raw.uri ?? '').match(/^spotify:track:([A-Za-z0-9]{22})$/)?.[1] ?? ''
    const artists = text(raw.subtitle, 300)
      .replace(/\u00a0/g, ' ')
      .split(/,\s*/)
      .map(name => text(name, 80))
      .filter(Boolean)
      .join(', ')
    tracks.push({
      title,
      artist: artists || 'unknown artist',
      album: '',
      duration: Math.max(0, Math.round(Number(raw.duration ?? 0) / 1000)),
      url: trackId ? `https://open.spotify.com/track/${trackId}` : undefined,
    })
  }
  return tracks
}

export function mapYandexPlaylist(json: unknown): IntegrationTrack[] {
  const root = record(json)
  if (!root) return []
  const result = record(root.result)
  const playlist = record(root.playlist) ?? record(result?.playlist) ?? result
  const rawTracks = Array.isArray(root.tracks)
    ? root.tracks
    : Array.isArray(playlist?.tracks)
      ? playlist.tracks
      : Array.isArray(result?.tracks)
        ? result.tracks
        : []
  const tracks: IntegrationTrack[] = []
  for (const item of rawTracks) {
    const wrapper = record(item)
    const raw = record(wrapper?.track) ?? wrapper
    if (!raw) continue
    const title = text(raw.title)
    if (!title) continue
    const artists = Array.isArray(raw.artists)
      ? raw.artists.map(a => text(record(a)?.name, 80)).filter(Boolean)
      : []
    const album = record(raw.album) ?? record(Array.isArray(raw.albums) ? raw.albums[0] : null)
    const trackId = text(raw.id, 40) || text(raw.realId, 40)
    const albumId = text(album?.id, 40)
    tracks.push({
      title,
      artist: artists.join(', ') || 'unknown artist',
      album: text(album?.title, 120),
      duration: Math.max(0, Math.round(Number(raw.durationMs ?? 0) / 1000)),
      url: trackId && albumId ? `https://music.yandex.ru/album/${albumId}/track/${trackId}` : undefined,
    })
  }
  return tracks
}

import { describe, expect, it, vi } from 'vitest'
import { fetchSpotifyEmbedTracks, fetchSpotifyOEmbedTrack, mapSpotifyPage, mapSpotifyTrack, mapYandexPlaylist, parseEmbedRef, parseSpotifyEmbedRef, parseSpotifyPlaylistUrl, parseSpotifyTrackUrl, parseYandexPlaylistUrl, parseYandexTrackUrl, sanitizeImportSession } from './integrations'

describe('playlist URL parsing', () => {
  it('accepts Spotify playlist links, URIs and embed URLs', () => {
    expect(parseSpotifyPlaylistUrl('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc')).toBe('37i9dQZF1DXcBWIGoYBM5M')
    expect(parseSpotifyPlaylistUrl('https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M')).toBe('37i9dQZF1DXcBWIGoYBM5M')
    expect(parseSpotifyPlaylistUrl('spotify:playlist:37i9dQZF1DXcBWIGoYBM5M')).toBe('37i9dQZF1DXcBWIGoYBM5M')
  })

  it('accepts Spotify track links, URIs and embed URLs', () => {
    expect(parseSpotifyTrackUrl('https://open.spotify.com/track/4HCOHRCSQelz2GPX8iTamO?si=abc')).toBe('4HCOHRCSQelz2GPX8iTamO')
    expect(parseSpotifyTrackUrl('https://open.spotify.com/embed/track/4HCOHRCSQelz2GPX8iTamO')).toBe('4HCOHRCSQelz2GPX8iTamO')
    expect(parseSpotifyTrackUrl('spotify:track:4HCOHRCSQelz2GPX8iTamO')).toBe('4HCOHRCSQelz2GPX8iTamO')
  })

  it('rejects foreign Spotify URLs and malformed ids', () => {
    expect(parseSpotifyPlaylistUrl('https://evil.example/playlist/37i9dQZF1DXcBWIGoYBM5M')).toBeNull()
    expect(parseSpotifyPlaylistUrl('https://open.spotify.com/playlist/short')).toBeNull()
    expect(parseSpotifyPlaylistUrl('javascript:alert(1)')).toBeNull()
    expect(parseSpotifyTrackUrl('https://open.spotify.com/album/37i9dQZF1DXcBWIGoYBM5M')).toBeNull()
  })

  it('normalizes saved embed references', () => {
    expect(parseSpotifyEmbedRef({ kind: 'track', id: '4HCOHRCSQelz2GPX8iTamO' })).toEqual({ kind: 'track', id: '4HCOHRCSQelz2GPX8iTamO' })
    expect(parseSpotifyEmbedRef({ kind: 'playlist', id: '37i9dQZF1DXcBWIGoYBM5M' })).toEqual({ kind: 'playlist', id: '37i9dQZF1DXcBWIGoYBM5M' })
    expect(parseSpotifyEmbedRef({ kind: 'album', id: '37i9dQZF1DXcBWIGoYBM5M' })).toBeNull()
    expect(parseSpotifyEmbedRef({ kind: 'playlist', id: 'javascript:alert(1)' })).toBeNull()
    expect(parseSpotifyEmbedRef('playlist')).toBeNull()
  })

  it('parses generic embed refs for Spotify and Yandex', () => {
    expect(parseEmbedRef({ kind: 'track', id: '4HCOHRCSQelz2GPX8iTamO' })).toEqual({ provider: 'spotify', kind: 'track', id: '4HCOHRCSQelz2GPX8iTamO' })
    expect(parseEmbedRef({ provider: 'yandex', kind: 'playlist', id: '2132', owner: 'music-blog' })).toEqual({ provider: 'yandex', kind: 'playlist', id: '2132', owner: 'music-blog', albumId: undefined })
    expect(parseEmbedRef({ provider: 'yandex', kind: 'track', id: '456', albumId: '123' })).toEqual({ provider: 'yandex', kind: 'track', id: '456', owner: undefined, albumId: '123' })
    expect(parseEmbedRef({ provider: 'yandex', kind: 'playlist', id: '2132' })).toBeNull()
  })

  it('accepts Yandex playlist links', () => {
    expect(parseYandexPlaylistUrl('https://music.yandex.ru/users/12345/playlists/678')).toEqual({ uid: '12345', kind: '678' })
    expect(parseYandexPlaylistUrl('https://music.yandex.com/users/foo/playlists/bar')).toEqual({ uid: 'foo', kind: 'bar' })
    expect(parseYandexPlaylistUrl('https://music.yandex.ru/playlists/678')).toEqual({ uid: 'me', kind: '678' })
    expect(parseYandexPlaylistUrl('https://music.yandex.ru/playlists/lk.c6097189-cf78-418e-ba11-04a0bffde180')).toEqual({ uid: 'me', kind: 'lk.c6097189-cf78-418e-ba11-04a0bffde180' })
  })

  it('accepts Yandex track links', () => {
    expect(parseYandexTrackUrl('https://music.yandex.ru/album/123/track/456')).toEqual({ albumId: '123', trackId: '456' })
    expect(parseYandexTrackUrl('https://music.yandex.com/album/abc/track/def/')).toEqual({ albumId: 'abc', trackId: 'def' })
  })

  it('rejects foreign Yandex URLs', () => {
    expect(parseYandexPlaylistUrl('https://music.example.com/users/1/playlists/2')).toBeNull()
    expect(parseYandexTrackUrl('https://music.example.com/album/1/track/2')).toBeNull()
  })
})

describe('import session sanitization', () => {
  it('restores a valid import session and drops unsafe fields', () => {
    expect(sanitizeImportSession({
      provider: 'spotify',
      via: 'embed',
      tracks: [
        { title: ' Song ', artist: ' Artist ', album: ' Album ', duration: 12.6, url: 'https://open.spotify.com/track/4HCOHRCSQelz2GPX8iTamO' },
        { title: 'Bad', artist: 'X', album: 'Y', duration: 10, url: 'javascript:alert(1)' },
        { title: '', artist: 'X', album: 'Y', duration: 10, url: 'https://open.spotify.com/track/4HCOHRCSQelz2GPX8iTamO' },
      ],
    })).toEqual({
      provider: 'spotify',
      via: 'embed',
      tracks: [
        { title: 'Song', artist: 'Artist', album: 'Album', duration: 13, url: 'https://open.spotify.com/track/4HCOHRCSQelz2GPX8iTamO' },
        { title: 'Bad', artist: 'X', album: 'Y', duration: 10, url: undefined },
      ],
    })
  })

  it('rejects unknown providers and empty sessions', () => {
    expect(sanitizeImportSession({ provider: 'soundcloud', via: 'embed', tracks: [] })).toBeNull()
    expect(sanitizeImportSession({ provider: 'spotify', via: null, tracks: [] })).toBeNull()
  })
})

describe('playlist response mapping', () => {
  it('maps a single Spotify track', () => {
    expect(mapSpotifyTrack({
      name: 'Song',
      artists: [{ name: 'Artist' }],
      album: { name: 'Album' },
      duration_ms: 185000,
      external_urls: { spotify: 'https://open.spotify.com/track/xyz' },
    })).toEqual({
      title: 'Song',
      artist: 'Artist',
      album: 'Album',
      duration: 185,
      url: 'https://open.spotify.com/track/xyz',
    })
  })

  it('falls back to oEmbed for a Spotify track when API metadata is unavailable', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({
      title: 'Song',
      author_name: 'Artist',
    }), { status: 200 }))
    try {
      expect(await fetchSpotifyOEmbedTrack('4HCOHRCSQelz2GPX8iTamO')).toEqual({
        title: 'Song',
        artist: 'unknown artist',
        album: '',
        duration: 0,
        url: 'https://open.spotify.com/track/4HCOHRCSQelz2GPX8iTamO',
      })
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('maps a Spotify page and keeps the next cursor', () => {
    const result = mapSpotifyPage({
      next: 'https://api.spotify.com/v1/playlists/abc/tracks?offset=100',
      items: [{ track: {
        name: 'Song',
        artists: [{ name: 'Artist' }, { name: 'Guest' }],
        album: { name: 'Album' },
        duration_ms: 185000,
        external_urls: { spotify: 'https://open.spotify.com/track/xyz' },
      } }],
    })
    expect(result.next).toContain('offset=100')
    expect(result.tracks[0]).toEqual({
      title: 'Song',
      artist: 'Artist, Guest',
      album: 'Album',
      duration: 185,
      url: 'https://open.spotify.com/track/xyz',
    })
  })

  it('maps Spotify embed tracks when the Web API is blocked', async () => {
    const nextData = JSON.stringify({
      props: { pageProps: { state: { data: { entity: { trackList: [{
        uri: 'spotify:track:4HCOHRCSQelz2GPX8iTamO',
        title: 'Song',
        subtitle: 'Artist,\u00a0Guest',
        duration: 185000,
      }, {}] } } } } },
    })
    vi.stubGlobal('fetch', async () => new Response(
      `<html><script id="__NEXT_DATA__" type="application/json">${nextData}</script></html>`,
      { status: 200 },
    ))
    try {
      expect(await fetchSpotifyEmbedTracks('37i9dQZF1DXcBWIGoYBM5M')).toEqual([{
        title: 'Song',
        artist: 'Artist, Guest',
        album: '',
        duration: 185,
        url: 'https://open.spotify.com/track/4HCOHRCSQelz2GPX8iTamO',
      }])
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('maps Yandex tracks from result wrapper and ignores empty entries', () => {
    const tracks = mapYandexPlaylist({
      tracks: [
        { id: 456, title: 'Песня', artists: [{ name: 'Исполнитель' }], album: { id: 123, title: 'Альбом' }, durationMs: 200000 },
        {},
      ],
    })
    expect(tracks).toEqual([{
      title: 'Песня',
      artist: 'Исполнитель',
      album: 'Альбом',
      duration: 200,
      url: 'https://music.yandex.ru/album/123/track/456',
    }])

    const fromResult = mapYandexPlaylist({
      result: { tracks: [{ id: 1, title: 'A', artists: [{ name: 'B' }], album: { id: 2, title: 'C' }, durationMs: 1000 }] },
    })
    expect(fromResult[0]?.title).toBe('A')
  })
})

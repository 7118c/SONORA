export interface LyricsLine {
  time: number;
  text: string;
}

export interface Track {
  id: string;
  title: string;
  artistId: string;
  artist: string;
  artistAccent: string | null;
  albumId: string | null;
  album: string | null;
  albumAccent: string | null;
  durationMs: number;
  genre: string;
  releaseDate: string | null;
  audioUrl: string;
  artworkUrl: string | null;
  trackNumber: number;
  popularity: number;
  lyrics: LyricsLine[] | null;
  source: 'generated' | 'upload' | 'audius';
  provider?: string;
  providerId?: string | null;
  isPublic?: boolean;
  ownerId?: string | null;
  entryId?: string;
  position?: number;
  likedAt?: string;
  lastPlayed?: string;
  plays?: number;
}

export interface Artist {
  id: string;
  name: string;
  bio: string;
  genres: string[];
  accent: string;
  trackCount?: number;
  albumCount?: number;
  likedCount?: number;
}

export interface Album {
  id: string;
  title: string;
  artistId: string;
  artistName?: string;
  artistAccent?: string;
  genre: string;
  year: number;
  accent: string;
  coverUrl: string | null;
  trackCount?: number;
  likedCount?: number;
}

export interface Playlist {
  id: string;
  title: string;
  description: string;
  isPublic: boolean;
  isEditorial: boolean;
  accent: string;
  ownerId: string | null;
  ownerName: string | null;
  createdAt?: string;
  updatedAt?: string;
  trackCount?: number;
  durationMs?: number;
  tracks?: Track[];
}

export interface Genre {
  name: string;
  trackCount: number;
  accent: string;
}

export interface User {
  id: string;
  email: string;
  displayName: string;
  avatarColor: string;
  role: string;
  createdAt: string;
}

export type RepeatMode = 'off' | 'all' | 'one';

export interface QueueItem {
  /** unique key so the same track can appear twice in the queue */
  key: string;
  track: Track;
  source?: string;
}

export interface Preferences {
  accentColor: string;
  volume: number;
  crossfadeMs: number;
  showVisualizer: boolean;
  reducedMotion: boolean;
  queue?: { trackIds: string[]; index: number } | null;
}

export interface HistoryItem {
  id: string;
  playedAt: string;
  msPlayed: number;
  source: string | null;
  track: Track;
}

export interface Stats {
  totals: {
    plays: number;
    minutes: number;
    liked: number;
    playlists: number;
    uniqueTracks: number;
    uniqueArtists: number;
  };
  topTracks: Track[];
  topArtists: { id: string; name: string; accent: string; plays: number; minutes: number }[];
  topGenres: { genre: string; plays: number }[];
  daily: { day: string; plays: number; ms: number }[];
}

export interface HomeData {
  greeting: string;
  trending: Track[];
  recentlyAdded: Track[];
  featuredAlbums: Album[];
  popularArtists: Artist[];
  genres: Genre[];
  editorialPlaylists: Playlist[];
  recentlyPlayed: Track[];
  recommended: Track[];
  becauseYouLike: Track[];
  topGenres: { genre: string; plays: number }[];
  personalized: boolean;
}

export interface SearchResults {
  query: string;
  tracks?: Track[];
  artists?: Artist[];
  albums?: Album[];
  playlists?: Playlist[];
  genres?: Genre[];
  total?: number;
}

export interface Suggestion {
  type: 'track' | 'artist' | 'album' | 'playlist';
  id: string;
  label: string;
  sublabel: string;
  accent: string | null;
}

export interface ProviderTrack {
 provider:'audius'|'apple'; providerId:string; id:string; title:string; artist:string; album:string|null; durationMs:number; genre:string; releaseDate:string|null; artworkUrl:string|null; playbackType:'full'|'unavailable'|'subscriber'; playable:boolean; providerUrl:string|null; artistVerified?:boolean; alternatives?:ProviderTrack[];
}
export interface ProviderArtist {provider:string;id:string;name:string;artworkUrl:string|null;providerUrl:string|null;bio?:string;verified?:boolean;handle?:string}
export interface ProviderResults {provider:string;tracks:ProviderTrack[];artists:ProviderArtist[];albums:{id:string;title:string;artist:string;artworkUrl:string|null;providerUrl:string|null}[]}

export interface ProviderRelease {provider:string;id:string;title:string;artist:string;artworkUrl:string|null;providerUrl:string|null;isAlbum:boolean;releaseDate:string|null;trackCount:number|null}
export interface FederatedProvider {id:'local'|'audius'|'apple';status:'ok'|'error'|'disconnected';error?:string;errors?:string[];tracks?: (ProviderTrack | Track)[];artists?: (ProviderArtist | Artist)[];albums?: (ProviderRelease | Album)[];playlists?: (ProviderRelease | Playlist)[];hasMore?:boolean}
export interface FederatedPage {query:string;offset:number;limit:number;providers:FederatedProvider[]}
export interface ProviderArtistPage {artist:ProviderArtist;tracks:ProviderTrack[];albums:ProviderRelease[];related:ProviderArtist[];hasMore:boolean;errors:string[]}
export interface ProviderReleasePage {release:ProviderRelease;tracks:ProviderTrack[];hasMore:boolean}

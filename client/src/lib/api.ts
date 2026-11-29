import type {
  Album, Artist, Genre, HistoryItem, HomeData, Playlist, Preferences,
  SearchResults, Stats, Suggestion, Track, User, ProviderResults, ProviderTrack, FederatedPage, ProviderArtistPage, ProviderReleasePage,
} from './types';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = 'ApiError';
  }
}

// Sessions use the HttpOnly same-origin cookie; discard any token from older releases.
localStorage.removeItem('sonora.token');

interface RequestOptions {
  method?: string;
  body?: unknown;
  signal?: AbortSignal;
  formData?: FormData;
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';

  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: opts.method || 'GET',
      headers,
      body: opts.formData ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
      credentials: 'same-origin',
      signal: opts.signal,
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ApiError(0, 'Network error — check your connection and try again.');
  }

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = null; }
  }

  if (!res.ok) {
    const message = (data as { error?: string })?.error || `Request failed (${res.status})`;
    throw new ApiError(res.status, message);
  }
  return data as T;
}

const qs = (params: Record<string, string | number | boolean | undefined | null>) => {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
};

/* ----------------------------- auth ------------------------------ */
export const api = {
  signup: (body: { email: string; password: string; displayName?: string }) =>
    request<{ user: User; token: string }>('/auth/signup', { method: 'POST', body }),
  login: (body: { email: string; password: string }) =>
    request<{ user: User; token: string }>('/auth/login', { method: 'POST', body }),
  logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
  me: () => request<{ user: User | null }>('/auth/me'),
  updateMe: (body: { displayName?: string; avatarColor?: string }) =>
    request<{ user: User }>('/auth/me', { method: 'PATCH', body }),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean; token: string }>('/auth/password', { method: 'POST', body }),

  providers: () => request<{providers:{id:string;available:boolean;note?:string}[]}>('/providers/status'),
  providerSearch: (q:string, provider:string, signal?:AbortSignal) => request<ProviderResults>(`/providers/search${qs({q,provider})}`,{signal}),
  federated: (q:string,type:string,provider:string,offset:number,storefront:string,signal?:AbortSignal) => request<FederatedPage>(`/providers/federated${qs({q,type,provider,offset,limit:20,storefront})}`,{signal}),
  providerArtist: (provider:string,id:string,offset:number,storefront:string,signal?:AbortSignal) => request<ProviderArtistPage>(`/providers/${provider}/artists/${encodeURIComponent(id)}${qs({offset,limit:20,storefront})}`,{signal}),
  providerRelease: (provider:string,kind:string,id:string,offset:number,storefront:string,signal?:AbortSignal) => request<ProviderReleasePage>(`/providers/${provider}/${kind}/${encodeURIComponent(id)}${qs({offset,limit:20,storefront})}`,{signal}),
  audiusTrending: (genre?:string) => request<{provider:string;tracks:ProviderTrack[]}>(`/providers/audius/trending${qs({genre})}`),
  resolveAudius: (id:string) => request<{track:Track}>(`/providers/audius/${encodeURIComponent(id)}/resolve`,{method:'POST'}),

  /* --------------------------- catalog --------------------------- */
  home: () => request<HomeData>('/discover/home'),
  recommendations: () => request<{ tracks: Track[]; personalized: boolean; reason: string }>('/discover/recommendations'),
  trending: (genre?: string) => request<{ tracks: Track[]; genre: string | null }>(`/discover/trending${qs({ genre })}`),
  genre: (name: string) =>
    request<{ genre: string; tracks: Track[]; albums: Album[]; artists: Artist[] }>(`/discover/genre/${encodeURIComponent(name)}`),
  similar: (trackId: string) => request<{ tracks: Track[] }>(`/discover/similar/${trackId}`),

  tracks: (params: Record<string, string | number | undefined> = {}) =>
    request<{ tracks: Track[]; total: number; limit: number; offset: number }>(`/tracks${qs(params)}`),
  track: (id: string) => request<{ track: Track; album: Album | null; similar: Track[] }>(`/tracks/${id}`),

  albums: (params: Record<string, string | number | undefined> = {}) =>
    request<{ albums: Album[] }>(`/albums${qs(params)}`),
  album: (id: string) =>
    request<{ album: Album; artist: Artist; tracks: Track[]; related: Album[] }>(`/albums/${id}`),

  artists: () => request<{ artists: Artist[] }>('/artists'),
  artist: (id: string) =>
    request<{ artist: Artist; albums: Album[]; tracks: Track[]; similar: Artist[] }>(`/artists/${id}`),

  genres: () => request<{ genres: Genre[] }>('/genres'),

  search: (q: string, type = 'all', limit = 20, genre?: string, signal?: AbortSignal) =>
    request<SearchResults>(`/search${qs({ q, type, limit, genre })}`, { signal }),
  suggest: (q: string, signal?: AbortSignal) =>
    request<{ suggestions: Suggestion[] }>(`/search/suggest${qs({ q })}`, { signal }),

  playlist: (id: string) => request<{ playlist: Playlist; tracks: Track[] }>(`/playlists/${id}`),

  /* --------------------------- library --------------------------- */
  library: () =>
    request<{
      likedCount: number;
      playlists: Playlist[];
      artists: Artist[];
      albums: Album[];
    }>('/library'),
  likes: () => request<{ tracks: Track[] }>('/likes'),
  like: (trackId: string) => request<{ liked: boolean }>(`/likes/${trackId}`, { method: 'PUT' }),
  unlike: (trackId: string) => request<{ liked: boolean }>(`/likes/${trackId}`, { method: 'DELETE' }),

  history: (limit = 50) => request<{ items: HistoryItem[] }>(`/history${qs({ limit })}`),
  recordPlay: (body: { trackId: string; msPlayed: number; source?: string }) =>
    request<{ ok: boolean; recorded: boolean }>('/history', { method: 'POST', body }),
  clearHistory: () => request<{ ok: boolean }>('/history', { method: 'DELETE' }),

  stats: () => request<Stats>('/stats'),

  preferences: () => request<{ preferences: Preferences; persisted: boolean }>('/preferences'),
  savePreferences: (body: Partial<Preferences>) =>
    request<{ preferences: Preferences }>('/preferences', { method: 'PUT', body }),

  /* -------------------------- playlists -------------------------- */
  myPlaylists: () =>
    request<{ playlists: Playlist[]; editorial?: Playlist[] }>('/playlists?includeEditorial=true'),
  createPlaylist: (body: { title: string; description?: string; isPublic?: boolean; accent?: string }) =>
    request<{ playlist: Playlist }>('/playlists', { method: 'POST', body }),
  updatePlaylist: (id: string, body: Partial<Pick<Playlist, 'title' | 'description' | 'isPublic' | 'accent'>>) =>
    request<{ playlist: Playlist }>(`/playlists/${id}`, { method: 'PATCH', body }),
  deletePlaylist: (id: string) => request<{ ok: boolean }>(`/playlists/${id}`, { method: 'DELETE' }),
  duplicatePlaylist: (id: string) => request<{ playlist: Playlist }>(`/playlists/${id}/duplicate`, { method: 'POST' }),
  addToPlaylist: (id: string, trackIds: string[]) =>
    request<{ added: number; skipped: number; playlist: Playlist }>(`/playlists/${id}/tracks`, {
      method: 'POST', body: { trackIds },
    }),
  removeFromPlaylist: (id: string, trackId: string) =>
    request<{ ok: boolean; playlist: Playlist }>(`/playlists/${id}/tracks/${trackId}`, { method: 'DELETE' }),
  reorderPlaylist: (id: string, trackIds: string[]) =>
    request<{ playlist: Playlist }>(`/playlists/${id}/reorder`, { method: 'PUT', body: { trackIds } }),

  /* --------------------------- uploads --------------------------- */
  uploads: () => request<{ tracks: Track[] }>('/uploads'),
  upload: (formData: FormData) => request<{ track: Track }>('/uploads', { method: 'POST', formData }),
  deleteUpload: (id: string) => request<{ ok: boolean }>(`/uploads/${id}`, { method: 'DELETE' }),
  updateUpload: (id: string, body: { title?: string; durationMs?: number; isPublic?: boolean }) =>
    request<{ track: Track }>(`/uploads/${id}`, { method: 'PATCH', body }),
};

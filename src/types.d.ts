export interface Artist { id: string; name: string; images?: { url: string }[]; followers?: number; genres?: string[]; }
export interface AlbumRef { id: string; name: string; images: { url: string }[]; }
export interface Track {
  id: string;
  name: string;
  artists: { id: string; name: string }[];
  album: AlbumRef | null;
  durationMs: number;
  preview?: string | null;
  uri?: string;
  source: "spotify" | "local";
  filePath?: string;
  sizeMB?: number;
  audioUrl?: string; // URL direta pré-resolvida (link do YouTube etc)
}
export interface Playlist {
  id: string;
  name: string;
  description?: string;
  images?: { url: string }[];
  owner?: string;
  tracks: Track[];
  createdAt?: number;
}
export interface Album extends AlbumRef {
  artists: { id: string; name: string }[];
  releaseDate?: string;
  tracks: Track[];
}
export interface YtResolve {
  ok: boolean;
  url?: string;
  youtubeId?: string;
  youtubeUrl?: string;
  title?: string;
  durationSec?: number;
  thumbnail?: string;
  error?: string;
}

declare global {
  interface Window {
    pureza: {
      window: { minimize(): Promise<void>; maximize(): Promise<void>; close(): Promise<void>; ready(): void; };
      spotify: {
        configured(): Promise<boolean>;
        search(q: string, type?: string): Promise<{ tracks: Track[]; artists: Artist[]; albums: AlbumRef[]; playlists: Playlist[] }>;
        playlist(id: string): Promise<Playlist>;
        album(id: string): Promise<Album>;
        featured(): Promise<Playlist[]>;
        newReleases(): Promise<AlbumRef[]>;
        artist(id: string): Promise<Artist>;
        artistTop(id: string): Promise<Track[]>;
      };
      yt: { resolve(q: string): Promise<YtResolve>; resolveUrl(url: string): Promise<YtResolve & { author?: string }>; };
      lib: {
        pickFolder(): Promise<Track[] | null>;
        pickFiles(): Promise<Track[] | null>;
        local(): Promise<Track[]>;
        removeLocal(id: string): Promise<Track[]>;
        playlists(): Promise<Playlist[]>;
        createPlaylist(name: string): Promise<Playlist>;
        renamePlaylist(id: string, name: string): Promise<Playlist[]>;
        deletePlaylist(id: string): Promise<Playlist[]>;
        addToPlaylist(pid: string, t: Track): Promise<Playlist>;
        removeFromPlaylist(pid: string, tid: string): Promise<Playlist>;
        liked(): Promise<Track[]>;
        toggleLike(t: Track): Promise<Track[]>;
      };
      shell: { openExternal(url: string): Promise<void>; };
      discord: { setPlaying(track: Track): Promise<void>; clear(): Promise<void>; };
    };
  }
}

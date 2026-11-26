import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles.css";

// Stub para rodar no browser sem Electron (preview). No app real, o preload.cjs injeta window.pureza.
if (!(window as any).pureza) {
  const noop = async () => {};
  const empty = async () => [];
  const api = async (path: string) => {
    const r = await fetch(path); if (!r.ok) throw new Error(await r.text()); return r.json();
  };
  (window as any).pureza = {
    window: { minimize: noop, maximize: noop, close: noop },
    spotify: {
      configured: () => api("/api/configured"),
      search: (q: string, type = "track") => api(`/api/search?q=${encodeURIComponent(q)}&type=${type}`),
      playlist: (id: string) => api(`/api/playlist/${id}`),
      album: (id: string) => api(`/api/album/${id}`),
      featured: () => api("/api/featured"),
      newReleases: () => api("/api/newReleases"),
      artist: (id: string) => api(`/api/artist/${id}`),
      artistTop: (id: string) => api(`/api/artistTop/${id}`),
    },
    yt: {
      resolve: async () => ({ ok: false, error: "No preview, o áudio só funciona no app Electron. Baixe e rode com npm run dev." }),
      resolveUrl: async () => ({ ok: false, error: "No preview, o áudio só funciona no app Electron. Baixe e rode com npm run dev." }),
    },
    lib: {
      pickFolder: async () => null,
      pickFiles: async () => null,
      local: empty,
      removeLocal: empty,
      playlists: async () => [
        { id: "demo1", name: "Minha playlist", tracks: [], createdAt: Date.now() },
        { id: "demo2", name: "Favoritas de rock", tracks: [], createdAt: Date.now() },
      ],
      createPlaylist: async (name: string) => ({ id: "x", name, tracks: [], createdAt: Date.now() }),
      renamePlaylist: empty,
      deletePlaylist: empty,
      addToPlaylist: async () => null,
      removeFromPlaylist: async () => null,
      liked: empty,
      toggleLike: empty,
    },
    shell: { openExternal: noop },
    discord: { setPlaying: noop, clear: noop },
  };
}

ReactDOM.createRoot(document.getElementById("root")!).render(<App />);

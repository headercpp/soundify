// Dev-only: /api/* no Vite. Usa Deezer API (pública, grátis, sem login).
// Em produção, o Electron main faz o mesmo via IPC.
import type { Plugin } from "vite";

async function dz(endpoint: string): Promise<any> {
  const r = await fetch(`https://api.deezer.com${endpoint}`);
  if (!r.ok) throw new Error(`Deezer ${endpoint}: ${r.status}`);
  return r.json();
}
const mapTrack = (t: any) => t ? ({
  id: String(t.id), name: t.title,
  artists: [{ id: String(t.artist?.id || ""), name: t.artist?.name || "" }],
  album: t.album ? {
    id: String(t.album.id || ""), name: t.album.title || "",
    images: [t.album.cover_xl, t.album.cover_big, t.album.cover_medium, t.album.cover]
      .filter(Boolean).map((url: string) => ({ url })),
  } : null,
  durationMs: (t.duration || 0) * 1000,
  preview: t.preview || null,
  source: "spotify", // mantém esse nome no frontend/tipos
}) : null;
const mapAlbumRef = (a: any) => ({
  id: String(a.id), name: a.title,
  images: [a.cover_xl, a.cover_big, a.cover_medium, a.cover].filter(Boolean).map((url: string) => ({ url })),
  artists: a.artist ? [{ id: String(a.artist.id), name: a.artist.name }] : [],
  releaseDate: a.release_date,
});
const mapArtist = (a: any) => ({
  id: String(a.id), name: a.name,
  images: [a.picture_xl, a.picture_big, a.picture_medium, a.picture].filter(Boolean).map((url: string) => ({ url })),
  followers: a.nb_fan || 0, genres: [],
});
const mapPlaylist = (p: any) => ({
  id: String(p.id), name: p.title,
  images: [p.picture_xl, p.picture_big, p.picture_medium, p.picture].filter(Boolean).map((url: string) => ({ url })),
  description: p.description || "",
  owner: p.user?.name || p.creator?.name || "",
});

export default function spotifyDevPlugin(): Plugin {
  return {
    name: "music-dev-proxy",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith("/api/")) return next();
        const url = new URL(req.url, "http://localhost");
        try {
          let out: any = null;
          if (url.pathname === "/api/configured") out = true;
          else if (url.pathname === "/api/search") {
            const q = url.searchParams.get("q") || "";
            if (!q.trim()) out = { tracks: [], artists: [], albums: [], playlists: [] };
            else {
              const [tr, ar, al, pl] = await Promise.all([
                dz(`/search/track?q=${encodeURIComponent(q)}&limit=25`).catch(() => ({ data: [] })),
                dz(`/search/artist?q=${encodeURIComponent(q)}&limit=12`).catch(() => ({ data: [] })),
                dz(`/search/album?q=${encodeURIComponent(q)}&limit=12`).catch(() => ({ data: [] })),
                dz(`/search/playlist?q=${encodeURIComponent(q)}&limit=12`).catch(() => ({ data: [] })),
              ]);
              out = {
                tracks: (tr.data || []).map(mapTrack),
                artists: (ar.data || []).map(mapArtist),
                albums: (al.data || []).map(mapAlbumRef),
                playlists: (pl.data || []).map(mapPlaylist),
              };
            }
          }
          else if (url.pathname === "/api/featured") {
            const c: any = await dz(`/chart/0/playlists?limit=12`).catch(() => ({ data: [] }));
            out = (c.data || []).map(mapPlaylist);
          }
          else if (url.pathname === "/api/newReleases") {
            const c: any = await dz(`/chart/0/albums?limit=12`).catch(() => ({ data: [] }));
            out = (c.data || []).map(mapAlbumRef);
          }
          else if (url.pathname.startsWith("/api/playlist/")) {
            const id = url.pathname.slice("/api/playlist/".length);
            const p: any = await dz(`/playlist/${id}`);
            out = {
              id: String(p.id), name: p.title, description: p.description || "",
              images: [p.picture_xl, p.picture_big, p.picture_medium].filter(Boolean).map((url: string) => ({ url })),
              owner: p.creator?.name || p.user?.name || "",
              tracks: (p.tracks?.data || []).map(mapTrack).filter(Boolean),
            };
          }
          else if (url.pathname.startsWith("/api/album/")) {
            const id = url.pathname.slice("/api/album/".length);
            const a: any = await dz(`/album/${id}`);
            out = {
              id: String(a.id), name: a.title,
              images: [a.cover_xl, a.cover_big, a.cover_medium].filter(Boolean).map((url: string) => ({ url })),
              artists: a.artist ? [{ id: String(a.artist.id), name: a.artist.name }] : [],
              releaseDate: a.release_date,
              tracks: (a.tracks?.data || []).map((t: any) => mapTrack({
                ...t, album: { id: a.id, title: a.title, cover_xl: a.cover_xl, cover_big: a.cover_big, cover_medium: a.cover_medium },
              })),
            };
          }
          else if (url.pathname.startsWith("/api/artist/")) {
            const id = url.pathname.slice("/api/artist/".length);
            const a: any = await dz(`/artist/${id}`);
            out = mapArtist(a);
          }
          else if (url.pathname.startsWith("/api/artistTop/")) {
            const id = url.pathname.slice("/api/artistTop/".length);
            const d: any = await dz(`/artist/${id}/top?limit=15`);
            out = (d.data || []).map(mapTrack);
          }
          else return next();
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify(out));
        } catch (e: any) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: e?.message || String(e) }));
        }
      });
    },
  };
}

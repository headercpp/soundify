// Agora usa Deezer API (pública, grátis). Mantém o nome do módulo e as funções
// pra não quebrar o IPC. O frontend chama window.pureza.spotify.* igual antes.

async function dz(endpoint) {
  const r = await fetch(`https://api.deezer.com${endpoint}`);
  if (!r.ok) throw new Error(`Deezer ${endpoint}: ${r.status}`);
  return r.json();
}
function mapTrack(t) {
  if (!t) return null;
  return {
    id: String(t.id),
    name: t.title,
    artists: [{ id: String(t.artist?.id || ""), name: t.artist?.name || "" }],
    album: t.album ? {
      id: String(t.album.id || ""),
      name: t.album.title || "",
      images: [t.album.cover_xl, t.album.cover_big, t.album.cover_medium, t.album.cover]
        .filter(Boolean).map((url) => ({ url })),
    } : null,
    durationMs: (t.duration || 0) * 1000,
    preview: t.preview || null,
    source: "spotify",
  };
}
const mapAlbumRef = (a) => ({
  id: String(a.id), name: a.title,
  images: [a.cover_xl, a.cover_big, a.cover_medium, a.cover].filter(Boolean).map((url) => ({ url })),
  artists: a.artist ? [{ id: String(a.artist.id), name: a.artist.name }] : [],
  releaseDate: a.release_date,
});
const mapArtist = (a) => ({
  id: String(a.id), name: a.name,
  images: [a.picture_xl, a.picture_big, a.picture_medium, a.picture].filter(Boolean).map((url) => ({ url })),
  followers: a.nb_fan || 0, genres: [],
});
const mapPlaylist = (p) => ({
  id: String(p.id), name: p.title,
  images: [p.picture_xl, p.picture_big, p.picture_medium, p.picture].filter(Boolean).map((url) => ({ url })),
  description: p.description || "",
  owner: p.user?.name || p.creator?.name || "",
});

module.exports = {
  isConfigured: () => true,
  async search(q) {
    if (!q?.trim()) return { tracks: [], artists: [], albums: [], playlists: [] };
    const [tr, ar, al, pl] = await Promise.all([
      dz(`/search/track?q=${encodeURIComponent(q)}&limit=25`).catch(() => ({ data: [] })),
      dz(`/search/artist?q=${encodeURIComponent(q)}&limit=12`).catch(() => ({ data: [] })),
      dz(`/search/album?q=${encodeURIComponent(q)}&limit=12`).catch(() => ({ data: [] })),
      dz(`/search/playlist?q=${encodeURIComponent(q)}&limit=12`).catch(() => ({ data: [] })),
    ]);
    return {
      tracks: (tr.data || []).map(mapTrack),
      artists: (ar.data || []).map(mapArtist),
      albums: (al.data || []).map(mapAlbumRef),
      playlists: (pl.data || []).map(mapPlaylist),
    };
  },
  async getPlaylist(id) {
    const p = await dz(`/playlist/${id}`);
    return {
      id: String(p.id), name: p.title, description: p.description || "",
      images: [p.picture_xl, p.picture_big, p.picture_medium].filter(Boolean).map((url) => ({ url })),
      owner: p.creator?.name || p.user?.name || "",
      tracks: (p.tracks?.data || []).map(mapTrack).filter(Boolean),
    };
  },
  async getAlbum(id) {
    const a = await dz(`/album/${id}`);
    return {
      id: String(a.id), name: a.title,
      images: [a.cover_xl, a.cover_big, a.cover_medium].filter(Boolean).map((url) => ({ url })),
      artists: a.artist ? [{ id: String(a.artist.id), name: a.artist.name }] : [],
      releaseDate: a.release_date,
      tracks: (a.tracks?.data || []).map((t) => mapTrack({
        ...t, album: { id: a.id, title: a.title, cover_xl: a.cover_xl, cover_big: a.cover_big, cover_medium: a.cover_medium },
      })),
    };
  },
  async getFeatured() {
    try { const c = await dz(`/chart/0/playlists?limit=12`); return (c.data || []).map(mapPlaylist); }
    catch { return []; }
  },
  async getNewReleases() {
    try { const c = await dz(`/chart/0/albums?limit=12`); return (c.data || []).map(mapAlbumRef); }
    catch { return []; }
  },
  async getArtist(id) { return mapArtist(await dz(`/artist/${id}`)); },
  async getArtistTop(id) { const d = await dz(`/artist/${id}/top?limit=15`); return (d.data || []).map(mapTrack); },
};

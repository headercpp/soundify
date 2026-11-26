const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

let DB_PATH;
let db = { local: [], playlists: [], liked: [] };

function load() {
  try {
    if (fs.existsSync(DB_PATH)) {
      db = JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
      db.local ||= []; db.playlists ||= []; db.liked ||= [];
    }
  } catch {}
}
function save() {
  try { fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2)); } catch (e) { console.error(e); }
}
function uid() { return crypto.randomBytes(8).toString("hex"); }

function init(userDataDir) {
  DB_PATH = path.join(userDataDir, "soundify.json");
  load();
}

const AUDIO_EXT = new Set([".mp3", ".m4a", ".flac", ".wav", ".ogg", ".opus"]);

async function scanPath(filePath) {
  let mm;
  try { mm = require("music-metadata"); } catch { mm = null; }
  const stat = fs.statSync(filePath);
  let meta = { title: path.basename(filePath, path.extname(filePath)), artists: [], album: "", durationMs: 0, picture: null };
  if (mm) {
    try {
      const m = await mm.parseFile(filePath, { duration: true });
      meta.title = m.common.title || meta.title;
      meta.artists = m.common.artists || (m.common.artist ? [m.common.artist] : []);
      meta.album = m.common.album || "";
      meta.durationMs = Math.round((m.format.duration || 0) * 1000);
      const pic = m.common.picture?.[0];
      if (pic) meta.picture = `data:${pic.format};base64,${pic.data.toString("base64")}`;
    } catch {}
  }
  const id = "local:" + crypto.createHash("md5").update(filePath).digest("hex").slice(0, 16);
  return {
    id,
    name: meta.title,
    artists: meta.artists.map((n) => ({ id: "", name: n })),
    album: { id: "", name: meta.album, images: meta.picture ? [{ url: meta.picture }] : [] },
    durationMs: meta.durationMs,
    source: "local",
    filePath,
    sizeMB: Math.round(stat.size / 1024 / 1024 * 10) / 10,
  };
}

async function scanFiles(files) {
  const added = [];
  for (const f of files) {
    if (!AUDIO_EXT.has(path.extname(f).toLowerCase())) continue;
    if (db.local.some((t) => t.filePath === f)) continue;
    try { added.push(await scanPath(f)); } catch {}
  }
  db.local = [...db.local, ...added];
  save();
  return db.local;
}

async function scanFolder(dir) {
  const files = [];
  function walk(d) {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, entry.name);
      if (entry.isDirectory()) { try { walk(p); } catch {} }
      else if (AUDIO_EXT.has(path.extname(entry.name).toLowerCase())) files.push(p);
    }
  }
  try { walk(dir); } catch {}
  return scanFiles(files);
}

module.exports = {
  init,
  scanFiles,
  scanFolder,
  getLocal: () => db.local,
  removeLocal: (id) => { db.local = db.local.filter((t) => t.id !== id); save(); return db.local; },

  getPlaylists: () => db.playlists,
  createPlaylist: (name) => {
    const p = { id: uid(), name: name || "Nova playlist", tracks: [], createdAt: Date.now() };
    db.playlists.push(p); save(); return p;
  },
  renamePlaylist: (id, name) => {
    const p = db.playlists.find((x) => x.id === id);
    if (p) { p.name = name; save(); }
    return db.playlists;
  },
  deletePlaylist: (id) => {
    db.playlists = db.playlists.filter((p) => p.id !== id); save(); return db.playlists;
  },
  addToPlaylist: (pid, track) => {
    const p = db.playlists.find((x) => x.id === pid);
    if (p && !p.tracks.some((t) => t.id === track.id)) { p.tracks.push(track); save(); }
    return p;
  },
  removeFromPlaylist: (pid, trackId) => {
    const p = db.playlists.find((x) => x.id === pid);
    if (p) { p.tracks = p.tracks.filter((t) => t.id !== trackId); save(); }
    return p;
  },

  getLiked: () => db.liked,
  toggleLike: (track) => {
    const i = db.liked.findIndex((t) => t.id === track.id);
    if (i >= 0) db.liked.splice(i, 1);
    else db.liked.unshift(track);
    save();
    return db.liked;
  },
};

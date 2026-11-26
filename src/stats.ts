// Estatísticas de escuta — persistidas no localStorage.
// Contabiliza: plays (músicas completadas ou >50%) e tempo total ouvido.
import type { Track } from "./types";

type Entry = {
  track: Pick<Track, "id" | "name" | "artists" | "album" | "durationMs" | "source">;
  count: number;
  totalMs: number;
  lastPlayed: number;
};
type Store = Record<string, Entry>;

const KEY = "pm-stats";

function load(): Store {
  try { return JSON.parse(localStorage.getItem(KEY) || "{}"); }
  catch { return {}; }
}
function save(s: Store) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
}

/** Adiciona tempo ouvido e, se significativo, incrementa a contagem. */
export function recordListen(track: Track, elapsedMs: number, finished: boolean) {
  if (!track || elapsedMs < 1000) return; // ignora cliques instantâneos
  const s = load();
  const key = `${track.source}:${track.id}`;
  const e: Entry = s[key] || {
    track: { id: track.id, name: track.name, artists: track.artists, album: track.album, durationMs: track.durationMs, source: track.source },
    count: 0, totalMs: 0, lastPlayed: 0,
  };
  e.totalMs += elapsedMs;
  const significantHalf = track.durationMs > 0 && elapsedMs >= track.durationMs * 0.5;
  if (finished || significantHalf || elapsedMs >= 60000) e.count += 1;
  e.lastPlayed = Date.now();
  // mantém os dados atualizados caso a faixa tenha mudado de capa/nome
  e.track.name = track.name;
  e.track.album = track.album;
  s[key] = e;
  save(s);
}

export function topTracks(limit = 10): Entry[] {
  const s = load();
  return Object.values(s)
    .filter((e) => e.count > 0 || e.totalMs > 30000)
    .sort((a, b) => b.count - a.count || b.totalMs - a.totalMs)
    .slice(0, limit);
}

export function fmtDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}min`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem ? `${h}h ${rem}min` : `${h}h`;
}

export function clearStats() {
  try { localStorage.removeItem(KEY); } catch {}
}

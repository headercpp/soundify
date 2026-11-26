import { useEffect, useMemo, useRef, useState, useCallback, memo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Track, Playlist, Album, Artist, AlbumRef, YtResolve } from "./types";
import Intro from "./Intro";
import VolumeSlider from "./VolumeSlider";
import SeekBar from "./SeekBar";
import { playTick } from "./ui-sound";
import { recordListen, topTracks, fmtDuration } from "./stats";

type View =
  | { kind: "home" }
  | { kind: "search" }
  | { kind: "library" }
  | { kind: "liked" }
  | { kind: "top" }
  | { kind: "playlist"; id: string }
  | { kind: "album"; id: string }
  | { kind: "artist"; id: string };

type QueueCtx = { tracks: Track[]; index: number; label?: string };

function fmt(ms: number) {
  if (!ms || ms < 0) return "0:00";
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function artFor(t?: Track | null, fallback = "") {
  const u = t?.album?.images?.[0]?.url;
  return u || fallback;
}

const Card = memo(function Card({ img, title, sub, onClick, onPlay }: { img?: string; title: string; sub: string; onClick: () => void; onPlay?: () => void }) {
  return (
    <div className="card" onClick={onClick}>
      <div className="card-art">
        {img ? <img src={img} alt="" /> : null}
        {onPlay && (
          <button className="card-play" onClick={(e) => { e.stopPropagation(); onPlay(); }}>
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
          </button>
        )}
      </div>
      <div className="card-title">{title}</div>
      <div className="card-sub">{sub}</div>
    </div>
  );
});

const TrackRowMemo = memo(function TrackRowMemo({
  t, i, onPlay, isCurrent, isPlaying, liked, onLike, onContext,
}: {
  t: Track; i: number; onPlay: () => void; playlistId?: string;
  isCurrent: boolean; isPlaying: boolean; liked: boolean;
  onLike: () => void; onContext: (x: number, y: number) => void;
}) {
  return (
    <div
      className={"trow " + (isCurrent ? "playing" : "")}
      onDoubleClick={onPlay}
      onClick={onPlay}
      onContextMenu={(e) => { e.preventDefault(); onContext(e.clientX, e.clientY); }}
    >
      <div className="idx">{isCurrent && isPlaying ? "♪" : i + 1}</div>
      <div className="art">{artFor(t) ? <img src={artFor(t)} alt="" /> : null}</div>
      <div className="tt">
        <div className="nm">{t.name}{t.source === "local" && <span className="src-badge local">local</span>}</div>
        <div className="ar">{t.artists.map((a) => a.name).join(", ")}</div>
      </div>
      <div className="al">{t.album?.name || ""}</div>
      <div className="dur">{fmt(t.durationMs)}</div>
      <button
        className={"like " + (liked ? "on" : "")}
        onClick={(e) => { e.stopPropagation(); onLike(); }}
        data-tip="Curtir"
      >
        <svg viewBox="0 0 24 24" fill={liked ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2}>
          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
        </svg>
      </button>
    </div>
  );
});

export default function App() {
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", "dark");
    // Sinaliza pro main process que o renderer já pintou — libera o fade-in da janela
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        (window as any).pureza?.window?.ready?.();
      });
    });
  }, []);
  const [showIntro, setShowIntro] = useState<boolean>(true);

  const [view, setView] = useState<View>({ kind: "home" });
  const [spotifyOk, setSpotifyOk] = useState<boolean | null>(null);
  const [query, setQuery] = useState("");
  const [searchTab, setSearchTab] = useState<"tracks" | "artists" | "albums" | "playlists">("tracks");
  const [searchResults, setSearchResults] = useState<any>(null);
  const [searching, setSearching] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [featured, setFeatured] = useState<Playlist[]>([]);
  const [newReleases, setNewReleases] = useState<AlbumRef[]>([]);

  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [liked, setLiked] = useState<Track[]>([]);
  const [local, setLocal] = useState<Track[]>([]);

  const [currentPlaylist, setCurrentPlaylist] = useState<Playlist | null>(null);
  const [currentAlbum, setCurrentAlbum] = useState<Album | null>(null);
  const [currentArtist, setCurrentArtist] = useState<{ info: Artist; top: Track[] } | null>(null);

  const [modalNew, setModalNew] = useState(false);
  const [newName, setNewName] = useState("");
  const [modalLink, setModalLink] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkLoading, setLinkLoading] = useState(false);
  const [confirmState, setConfirmState] = useState<{ title: string; message: string; onConfirm: () => void; danger?: boolean } | null>(null);
  const [ctx, setCtx] = useState<{ x: number; y: number; track: Track; pid?: string } | null>(null);

  // Player
  const [queue, setQueue] = useState<QueueCtx>({ tracks: [], index: -1 });
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState<number>(() => parseFloat(localStorage.getItem("pm-vol") || "0.8"));
  const [shuffle, setShuffle] = useState<boolean>(() => localStorage.getItem("pm-shuffle") === "1");
  const [repeat, setRepeat] = useState<"off" | "all" | "one">(
    () => (localStorage.getItem("pm-repeat") as any) || "off"
  );
  const [crossfadeSec, setCrossfadeSec] = useState<number>(() => parseInt(localStorage.getItem("pm-crossfade") || "0"));
  const [sleepEndAt, setSleepEndAt] = useState<number | null>(null);
  const [sleepEndOfTrack, setSleepEndOfTrack] = useState(false);
  const [sleepRemaining, setSleepRemaining] = useState(0); // ms pra UI
  const [sleepMenu, setSleepMenu] = useState(false);
  const [crossfadeMenu, setCrossfadeMenu] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioRefB = useRef<HTMLAudioElement | null>(null);
  const [activeAudio, setActiveAudio] = useState<"A" | "B">("A");
  const activeAudioRef = useRef<"A" | "B">("A");
  useEffect(() => { activeAudioRef.current = activeAudio; }, [activeAudio]);
  const crossfadingRef = useRef(false);
  const skipPlayOnceRef = useRef(false);

  // Refs espelhos pra evitar stale closures no crossfade
  const queueRef = useRef<QueueCtx>({ tracks: [], index: -1 });
  const repeatRef = useRef(repeat);
  const shuffleRef = useRef(shuffle);
  const crossfadeRef = useRef(crossfadeSec);
  const volumeRef = useRef(volume);
  const durationRef = useRef(0);

  const current = queue.index >= 0 ? queue.tracks[queue.index] : null;

  // ---------- loaders ----------
  useEffect(() => {
    window.pureza.spotify.configured().then(setSpotifyOk);
    window.pureza.lib.playlists().then(setPlaylists);
    window.pureza.lib.liked().then(setLiked);
    window.pureza.lib.local().then(setLocal);
  }, []);

  useEffect(() => {
    if (spotifyOk === true && view.kind === "home") {
      window.pureza.spotify.featured().then(setFeatured).catch(() => {});
      window.pureza.spotify.newReleases().then(setNewReleases).catch(() => {});
    }
  }, [spotifyOk, view.kind]);

  useEffect(() => {
    if (view.kind !== "playlist") return;
    setCurrentPlaylist(null);
    const localPl = playlists.find((p) => p.id === view.id);
    if (localPl) { setCurrentPlaylist(localPl); return; }
    window.pureza.spotify.playlist(view.id).then(setCurrentPlaylist).catch(() => setToast("Falha ao carregar playlist"));
  }, [view, playlists]);

  useEffect(() => {
    if (view.kind !== "album") return;
    setCurrentAlbum(null);
    window.pureza.spotify.album(view.id).then(setCurrentAlbum).catch(() => setToast("Falha ao carregar álbum"));
  }, [view]);

  useEffect(() => {
    if (view.kind !== "artist") return;
    setCurrentArtist(null);
    Promise.all([window.pureza.spotify.artist(view.id), window.pureza.spotify.artistTop(view.id)])
      .then(([info, top]) => setCurrentArtist({ info, top }))
      .catch(() => setToast("Falha ao carregar artista"));
  }, [view]);

  // search (debounce)
  useEffect(() => {
    if (view.kind !== "search") return;
    if (!query.trim()) { setSearchResults(null); return; }
    const t = setTimeout(async () => {
      setSearching(true);
      try { setSearchResults(await window.pureza.spotify.search(query, "all")); }
      catch { setToast("Spotify não configurado. Edite o .env"); }
      finally { setSearching(false); }
    }, 350);
    return () => clearTimeout(t);
  }, [query, view.kind]);

  // ---------- toast ----------
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // ---------- audio handlers ----------
  useEffect(() => {
    // só aplica volume se não estiver no meio do crossfade
    if (crossfadingRef.current) return;
    const a = audioRef.current; const b = audioRefB.current;
    if (a) a.volume = volume;
    if (b) b.volume = volume;
  }, [volume]);
  useEffect(() => { localStorage.setItem("pm-vol", String(volume)); volumeRef.current = volume; }, [volume]);
  useEffect(() => { localStorage.setItem("pm-shuffle", shuffle ? "1" : "0"); shuffleRef.current = shuffle; }, [shuffle]);
  useEffect(() => { localStorage.setItem("pm-repeat", repeat); repeatRef.current = repeat; }, [repeat]);
  useEffect(() => { localStorage.setItem("pm-crossfade", String(crossfadeSec)); crossfadeRef.current = crossfadeSec; }, [crossfadeSec]);
  useEffect(() => { queueRef.current = queue; }, [queue]);
  useEffect(() => { durationRef.current = duration; }, [duration]);

  // Sleep timer: dispara pausa quando o tempo acaba
  useEffect(() => {
    if (!sleepEndAt) { setSleepRemaining(0); return; }
    const tick = () => {
      const rem = sleepEndAt - Date.now();
      setSleepRemaining(Math.max(0, rem));
      if (rem <= 0) {
        const a = audioRef.current; const b = audioRefB.current;
        if (a) a.pause(); if (b) b.pause();
        setPlaying(false);
        setSleepEndAt(null);
        setToast("Sleep timer: música pausada");
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [sleepEndAt]);

  const resolveSrc = useCallback(async (trk: Track): Promise<{ src: string; durationMs?: number } | null> => {
    if (trk.audioUrl) return { src: trk.audioUrl };
    if (trk.source === "local" && trk.filePath) return { src: "file:///" + trk.filePath.replace(/\\/g, "/") };
    if (trk.source === "spotify") {
      const q = `${trk.artists.map(a => a.name).join(" ")} ${trk.name}`;
      const r: YtResolve = await window.pureza.yt.resolve(q);
      if (r.ok && r.url) return { src: r.url, durationMs: r.durationSec ? r.durationSec * 1000 : undefined };
      if (trk.preview) { setToast("YouTube falhou — tocando preview de 30s"); return { src: trk.preview }; }
      setToast("Não foi possível resolver o áudio: " + (r.error || ""));
    }
    return null;
  }, []);

  const playTrack = useCallback(async (trk: Track) => {
    const a = activeAudioRef.current === "A" ? audioRef.current : audioRefB.current;
    const other = activeAudioRef.current === "A" ? audioRefB.current : audioRef.current;
    if (!a) return;
    // pausa o outro caso estivesse sobrando
    if (other) { try { other.pause(); } catch {}; other.src = ""; }
    setLoading(true); setPlaying(false); setPosition(0); setDuration(trk.durationMs || 0);
    try {
      const resolved = await resolveSrc(trk);
      if (!resolved) { setLoading(false); return; }
      if (resolved.durationMs) setDuration(resolved.durationMs);
      a.src = resolved.src;
      a.volume = volumeRef.current;
      await a.play();
      setPlaying(true);
    } catch (e: any) {
      setToast("Erro ao tocar: " + (e?.message || ""));
    } finally { setLoading(false); }
  }, [resolveSrc]);

  // Crossfade: começa o próximo no outro elemento e cruza volumes
  const startCrossfade = useCallback(async () => {
    if (crossfadingRef.current) return;
    const q = queueRef.current;
    if (!q || q.index < 0) return;
    // repeat one: sem crossfade, deixa onEnded cuidar
    if (repeatRef.current === "one") return;
    let nextIdx = -1;
    if (shuffleRef.current && q.tracks.length > 1) {
      while (nextIdx === q.index || nextIdx === -1) nextIdx = Math.floor(Math.random() * q.tracks.length);
    } else if (q.index < q.tracks.length - 1) nextIdx = q.index + 1;
    else if (repeatRef.current === "all") nextIdx = 0;
    else return;
    const nextTrk = q.tracks[nextIdx];
    if (!nextTrk) return;
    crossfadingRef.current = true;
    const resolved = await resolveSrc(nextTrk);
    if (!resolved) { crossfadingRef.current = false; return; }
    const activeKey = activeAudioRef.current;
    const active = activeKey === "A" ? audioRef.current : audioRefB.current;
    const inactive = activeKey === "A" ? audioRefB.current : audioRef.current;
    if (!active || !inactive) { crossfadingRef.current = false; return; }
    inactive.src = resolved.src;
    inactive.volume = 0;
    try { await inactive.play(); } catch { crossfadingRef.current = false; return; }
    const targetVol = volumeRef.current;
    const totalMs = crossfadeRef.current * 1000;
    const stepMs = 50;
    let elapsed = 0;
    const id = setInterval(() => {
      elapsed += stepMs;
      const p = Math.min(1, elapsed / totalMs);
      active.volume = Math.max(0, targetVol * (1 - p));
      inactive.volume = targetVol * p;
      if (p >= 1) {
        clearInterval(id);
        try { active.pause(); } catch {}
        active.src = "";
        active.volume = targetVol;
        inactive.volume = targetVol;
        const newKey: "A" | "B" = activeKey === "A" ? "B" : "A";
        activeAudioRef.current = newKey;
        setActiveAudio(newKey);
        if (resolved.durationMs) setDuration(resolved.durationMs);
        // sleep end-of-track: pausa depois do crossfade
        if (sleepEndOfTrack) {
          setTimeout(() => {
            const el = activeAudioRef.current === "A" ? audioRef.current : audioRefB.current;
            if (el) el.pause();
            setPlaying(false);
            setSleepEndOfTrack(false);
            setToast("Sleep timer: música pausada");
          }, 100);
        }
        // avança índice sem re-disparar playTrack
        skipPlayOnceRef.current = true;
        flushListen(true);
        listenTrackRef.current = nextTrk;
        listenStartRef.current = Date.now();
        setPosition(0);
        setQueue(qq => ({ ...qq, index: nextIdx }));
        crossfadingRef.current = false;
      }
    }, stepMs);
  }, [resolveSrc, sleepEndOfTrack]);

  const userStartedRef = useRef(false);
  const listenStartRef = useRef<number>(0);
  const listenTrackRef = useRef<Track | null>(null);
  const listenAccumRef = useRef<number>(0); // tempo já ouvido desta faixa (ms)

  const flushListen = useCallback((finished = false) => {
    const t = listenTrackRef.current; if (!t) return;
    const nowSince = listenStartRef.current ? Date.now() - listenStartRef.current : 0;
    const elapsed = listenAccumRef.current + nowSince;
    if (elapsed > 0) recordListen(t, elapsed, finished);
    listenAccumRef.current = 0;
    listenStartRef.current = 0;
  }, []);
  const playQueue = useCallback((tracks: Track[], startIndex = 0, label?: string) => {
    if (!tracks.length) return;
    userStartedRef.current = true;
    setQueue({ tracks, index: startIndex, label });
  }, []);

  useEffect(() => {
    if (!userStartedRef.current) return;
    // se foi uma transição de crossfade, não re-toca
    if (skipPlayOnceRef.current) { skipPlayOnceRef.current = false; return; }
    // ao trocar de faixa, grava a anterior
    flushListen(false);
    listenTrackRef.current = current || null;
    if (current) playTrack(current);
  }, [queue.tracks, queue.index, current?.id]);

  // acumula tempo quando pausa/retoma
  useEffect(() => {
    if (playing) {
      listenStartRef.current = Date.now();
    } else if (listenStartRef.current) {
      listenAccumRef.current += Date.now() - listenStartRef.current;
      listenStartRef.current = 0;
    }
  }, [playing]);

  useEffect(() => () => flushListen(false), []);

  // Discord Rich Presence
  useEffect(() => {
    if (current && playing) window.pureza.discord.setPlaying(current).catch(() => {});
    else window.pureza.discord.clear().catch(() => {});
  }, [current?.id, playing]);

  // Prefetch da próxima música (cache no main process)
  useEffect(() => {
    if (!current) return;
    const upcoming = shuffle
      ? queue.tracks.filter((_, i) => i !== queue.index).slice(0, 1)
      : queue.tracks[queue.index + 1] ? [queue.tracks[queue.index + 1]] : [];
    const t = upcoming[0];
    if (!t || t.source !== "spotify") return;
    const q = `${t.artists.map(a => a.name).join(" ")} ${t.name}`;
    const timer = setTimeout(() => { window.pureza.yt.resolve(q).catch(() => {}); }, 1500);
    return () => clearTimeout(timer);
  }, [queue.tracks, queue.index, shuffle, current?.id]);

  const pickNext = useCallback((q: typeof queue): number => {
    if (shuffle && q.tracks.length > 1) {
      let r = q.index;
      while (r === q.index) r = Math.floor(Math.random() * q.tracks.length);
      return r;
    }
    if (q.index < q.tracks.length - 1) return q.index + 1;
    if (repeat === "all") return 0;
    return q.index;
  }, [shuffle, repeat]);

  const activeEl = () => activeAudioRef.current === "A" ? audioRef.current : audioRefB.current;

  const next = useCallback(() => {
    setQueue((q) => ({ ...q, index: pickNext(q) }));
  }, [pickNext]);
  const prev = useCallback(() => {
    const a = activeEl();
    if (a && a.currentTime > 3) { a.currentTime = 0; return; }
    setQueue((q) => (q.index > 0 ? { ...q, index: q.index - 1 } : q));
  }, []);
  const handleEnded = useCallback(() => {
    if (crossfadingRef.current) return; // já virou pelo crossfade
    flushListen(true);
    if (sleepEndOfTrack) {
      setPlaying(false);
      setSleepEndOfTrack(false);
      setToast("Sleep timer: música pausada");
      return;
    }
    if (repeat === "one") {
      const a = activeEl(); if (a) { a.currentTime = 0; a.play(); }
      listenStartRef.current = Date.now();
      return;
    }
    next();
  }, [repeat, next, flushListen, sleepEndOfTrack]);

  const togglePlay = useCallback(() => {
    const a = activeEl(); if (!a || !current) return;
    if (a.paused) { a.play().then(() => setPlaying(true)); }
    else { a.pause(); setPlaying(false); }
  }, [current]);

  const onTimeUpdate = useCallback((el: HTMLAudioElement, which: "A" | "B") => {
    if (which !== activeAudioRef.current) return;
    const pos = Math.round((el.currentTime || 0) * 1000);
    setPosition(pos);
    // dispara crossfade quando faltar <= crossfadeSec
    const cf = crossfadeRef.current;
    const dur = durationRef.current;
    if (cf > 0 && dur > 0 && !crossfadingRef.current) {
      const remaining = dur - pos;
      if (remaining > 0 && remaining <= cf * 1000) startCrossfade();
    }
  }, [startCrossfade]);

  const setSleep = (minutes: number | null) => {
    if (minutes === null) { setSleepEndAt(null); setSleepEndOfTrack(false); return; }
    setSleepEndOfTrack(false);
    setSleepEndAt(Date.now() + minutes * 60 * 1000);
  };

  // ---------- playlist ops ----------
  async function createPlaylist() {
    if (!newName.trim()) return;
    const p = await window.pureza.lib.createPlaylist(newName.trim());
    setPlaylists(await window.pureza.lib.playlists());
    setNewName(""); setModalNew(false);
    setView({ kind: "playlist", id: p.id });
  }

  async function playFromLink() {
    const url = linkUrl.trim();
    if (!url) return;
    setLinkLoading(true);
    try {
      const r = await window.pureza.yt.resolveUrl(url);
      if (!r.ok || !r.url) {
        setToast("Link inválido: " + (r.error || "não foi possível resolver"));
        setLinkLoading(false);
        return;
      }
      const fakeTrack: Track = {
        id: "yt-" + r.youtubeId,
        name: r.title || "YouTube",
        artists: [{ id: "", name: (r as any).author || "YouTube" }],
        album: r.thumbnail ? { id: "", name: "YouTube", images: [{ url: r.thumbnail }] } : null,
        durationMs: (r.durationSec || 0) * 1000,
        preview: null,
        source: "spotify",
        audioUrl: r.url,
      };
      userStartedRef.current = true;
      setQueue({ tracks: [fakeTrack], index: 0, label: "Link" });
      setLinkUrl(""); setModalLink(false);
    } catch (e: any) {
      setToast("Erro: " + (e?.message || ""));
    } finally { setLinkLoading(false); }
  }
  async function addToPlaylist(pid: string, t: Track) {
    await window.pureza.lib.addToPlaylist(pid, t);
    setPlaylists(await window.pureza.lib.playlists());
    setToast("Adicionado à playlist");
  }
  async function toggleLike(t: Track) {
    const l = await window.pureza.lib.toggleLike(t);
    setLiked(l);
    setToast(l.some((x) => x.id === t.id) ? "Salvo em Curtidas" : "Removido das curtidas");
  }

  async function importFolder() {
    const r = await window.pureza.lib.pickFolder();
    if (r) { setLocal(r); setToast(`${r.length} música${r.length === 1 ? "" : "s"} importada${r.length === 1 ? "" : "s"}`); }
  }
  async function importFiles() {
    const r = await window.pureza.lib.pickFiles();
    if (r) { setLocal(r); setToast(`${r.length} música${r.length === 1 ? "" : "s"} importada${r.length === 1 ? "" : "s"}`); }
  }

  // ---------- derived ----------
  const sidebarPlaylists = playlists;
  const w = window.pureza.window;
  const isLiked = (t: Track) => liked.some((l) => l.id === t.id);

  // ---------- render helpers ----------
  const TrackRow = useCallback(({ t, i, onPlay, playlistId }: { t: Track; i: number; onPlay: () => void; playlistId?: string }) => (
    <TrackRowMemo
      t={t} i={i} onPlay={onPlay} playlistId={playlistId}
      isCurrent={current?.id === t.id}
      isPlaying={playing}
      liked={isLiked(t)}
      onLike={() => toggleLike(t)}
      onContext={(x, y) => setCtx({ x, y, track: t, pid: playlistId })}
    />
  ), [current?.id, playing, liked]);


  return (
    <>
    <AnimatePresence>
      {showIntro && (
        <Intro onDone={() => setShowIntro(false)} />
      )}
    </AnimatePresence>
    <div className="app" onClick={() => { setCtx(null); setSleepMenu(false); setCrossfadeMenu(false); }}>
      {/* Titlebar */}
      <div className="titlebar">
        <div className="app-name">
          <svg viewBox="0 0 24 24" fill="none">
            <defs>
              <linearGradient id="pm-mark" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#a855f7" />
                <stop offset="1" stopColor="#ec4899" />
              </linearGradient>
            </defs>
            <motion.circle
              cx="12" cy="12" r="10" fill="none" stroke="url(#pm-mark)" strokeWidth="1.5"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: [0, 1, 1, 0] }}
              transition={{ duration: 4, times: [0, 0.35, 0.75, 1], repeat: Infinity, ease: "easeInOut" }}
            />
            <motion.path
              d="M10 8.5 L16 12 L10 15.5 Z" fill="none" stroke="url(#pm-mark)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: [0, 0, 1, 1, 0] }}
              transition={{ duration: 4, times: [0, 0.3, 0.55, 0.75, 1], repeat: Infinity, ease: "easeInOut" }}
            />
          </svg>
          Soundify
        </div>
        <label className="search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            placeholder="O que você quer ouvir hoje?"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setView({ kind: "search" })}
          />
        </label>
        <div className="traffic">
          <span className="dot" data-tip="Minimizar" onClick={() => w.minimize()}><svg viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth={1.4}><path d="M2 5h6" /></svg></span>
          <span className="dot" data-tip="Tela cheia" onClick={() => w.maximize()}><svg viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round"><path d="M2 4V2h2M6 2h2v2M8 6v2H6M4 8H2V6" /></svg></span>
          <span className="dot close" data-tip="Fechar" onClick={() => w.close()}><svg viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth={1.4}><path d="M3 3l4 4M7 3l-4 4" /></svg></span>
        </div>
      </div>

      {/* Body */}
      <div className="body">
        <aside className="sidebar">
          <div className="side-group">
            <h4>Navegar</h4>
            <div className="side-items">
              <div className={"side-item " + (view.kind === "home" ? "active" : "")} onClick={() => { if (view.kind !== "home") playTick(); setView({ kind: "home" }); }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M3 12l9-9 9 9M5 10v10h14V10" /></svg>
                Início
              </div>
              <div className={"side-item " + (view.kind === "search" ? "active" : "")} onClick={() => { if (view.kind !== "search") playTick(); setView({ kind: "search" }); }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
                Buscar
              </div>
              <div className={"side-item " + (view.kind === "library" ? "active" : "")} onClick={() => { if (view.kind !== "library") playTick(); setView({ kind: "library" }); }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M4 19V5a1 1 0 0 1 1-1h3v16H5a1 1 0 0 1-1-1zM10 4h3v16h-3zM15 4l5 15-3 1-5-15z" /></svg>
                Sua biblioteca
              </div>
              <div className={"side-item " + (view.kind === "liked" ? "active" : "")} onClick={() => { if (view.kind !== "liked") playTick(); setView({ kind: "liked" }); }}>
                <svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" /></svg>
                Músicas curtidas <span className="count">{liked.length}</span>
              </div>
              <div className={"side-item " + (view.kind === "top" ? "active" : "")} onClick={() => { if (view.kind !== "top") playTick(); setView({ kind: "top" }); }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M7 20h10M12 4v16M7 10l5-6 5 6" /></svg>
                Mais ouvidas
              </div>
            </div>
          </div>

          <div className="side-group">
            <h4>Playlists</h4>
            <div className="pl-list">
              {sidebarPlaylists.map((p) => (
                <div
                  key={p.id}
                  className={"pl-item " + (view.kind === "playlist" && view.id === p.id ? "active" : "")}
                  onClick={() => { const diff = view.kind !== "playlist" || view.id !== p.id; if (diff) playTick(); setView({ kind: "playlist", id: p.id }); }}
                >
                  <div className="pl-swatch" />
                  <span className="pl-name">{p.name}</span>
                </div>
              ))}
            </div>
            <button className="btn-add" onClick={() => setModalNew(true)}>+ Nova playlist</button>
          </div>

          <div className="side-group">
            <h4>Local</h4>
            <div className="side-items">
              <div className="side-item" onClick={importFolder}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>
                Importar pasta
              </div>
              <div className="side-item" onClick={importFiles}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /></svg>
                Importar arquivos
              </div>
              <div className="side-item" onClick={() => setModalLink(true)}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 1 0-7-7l-1 1" /><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 1 0 7 7l1-1" /></svg>
                Tocar por link
              </div>
            </div>
          </div>
        </aside>

        {/* MAIN */}
        <main className="main">
          {spotifyOk === false && (
            <div className="config-warn">
              <b>Spotify não configurado.</b> Crie um app em{" "}
              <a href="#" onClick={(e) => { e.preventDefault(); window.pureza.shell.openExternal("https://developer.spotify.com/dashboard"); }}>developer.spotify.com/dashboard</a>
              {" "}e coloque <code>SPOTIFY_CLIENT_ID</code> e <code>SPOTIFY_CLIENT_SECRET</code> no arquivo <code>.env</code>. Reinicie o app depois.
              <br />Enquanto isso, a busca/catálogo do Spotify ficam offline — mas <b>músicas locais tocam normalmente</b>.
            </div>
          )}

          {view.kind === "home" && (
            <>
              <div className="view-header">
                <h1>Boa {new Date().getHours() < 12 ? "manhã" : new Date().getHours() < 18 ? "tarde" : "noite"}</h1>
              </div>
              {liked.length > 0 && (
                <div className="section">
                  <h2>Suas curtidas</h2>
                  <div className="tracklist">
                    {liked.slice(0, 5).map((t, i) => (
                      <TrackRow key={t.id} t={t} i={i} onPlay={() => playQueue(liked, i, "Curtidas")} />
                    ))}
                  </div>
                </div>
              )}
              {featured.length > 0 && (
                <div className="section">
                  <h2>Playlists em destaque</h2>
                  <div className="grid">
                    {featured.map((p) => (
                      <Card
                        key={p.id}
                        img={p.images?.[0]?.url}
                        title={p.name}
                        sub={p.description?.replace(/<[^>]+>/g, "") || "Playlist"}
                        onClick={() => setView({ kind: "playlist", id: p.id })}
                      />
                    ))}
                  </div>
                </div>
              )}
              {newReleases.length > 0 && (
                <div className="section">
                  <h2>Lançamentos</h2>
                  <div className="grid">
                    {newReleases.map((a: any) => (
                      <Card
                        key={a.id}
                        img={a.images?.[0]?.url}
                        title={a.name}
                        sub={a.artists?.map((x: any) => x.name).join(", ") || ""}
                        onClick={() => setView({ kind: "album", id: a.id })}
                      />
                    ))}
                  </div>
                </div>
              )}
              {spotifyOk && featured.length === 0 && newReleases.length === 0 && (
                <div className="empty">Carregando charts…</div>
              )}
            </>
          )}

          {view.kind === "search" && (
            <>
              <div className="view-header">
                <h1>Buscar</h1>
                <div className="meta">{searching ? "buscando…" : query ? `Resultados para "${query}"` : "Digite algo na busca"}</div>
              </div>
              {searchResults && (
                <>
                  <div style={{ display: "flex", gap: 6, marginBottom: 20 }}>
                    {(["tracks", "artists", "albums", "playlists"] as const).map((k) => (
                      <button key={k} className="btn-ghost" style={searchTab === k ? { background: "var(--fg)", color: "var(--bg)", border: "1px solid var(--fg)" } : {}} onClick={() => setSearchTab(k)}>
                        {k === "tracks" ? "Músicas" : k === "artists" ? "Artistas" : k === "albums" ? "Álbuns" : "Playlists"} ({searchResults[k]?.length || 0})
                      </button>
                    ))}
                  </div>

                  {searchTab === "tracks" && (
                    <div className="tracklist">
                      {(searchResults.tracks || []).map((t: Track, i: number) => (
                        <TrackRow key={t.id} t={t} i={i} onPlay={() => playQueue(searchResults.tracks, i, `Busca: ${query}`)} />
                      ))}
                    </div>
                  )}
                  {searchTab === "artists" && (
                    <div className="grid">
                      {(searchResults.artists || []).map((a: Artist) => (
                        <Card key={a.id} img={a.images?.[0]?.url} title={a.name} sub={`${(a.followers || 0).toLocaleString("pt-BR")} seguidores`} onClick={() => setView({ kind: "artist", id: a.id })} />
                      ))}
                    </div>
                  )}
                  {searchTab === "albums" && (
                    <div className="grid">
                      {(searchResults.albums || []).map((a: any) => (
                        <Card key={a.id} img={a.images?.[0]?.url} title={a.name} sub={a.artists?.map((x: any) => x.name).join(", ") || ""} onClick={() => setView({ kind: "album", id: a.id })} />
                      ))}
                    </div>
                  )}
                  {searchTab === "playlists" && (
                    <div className="grid">
                      {(searchResults.playlists || []).map((p: Playlist) => (
                        <Card key={p.id} img={p.images?.[0]?.url} title={p.name} sub={p.owner || ""} onClick={() => setView({ kind: "playlist", id: p.id })} />
                      ))}
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {view.kind === "library" && (
            <>
              <div className="view-header">
                <h1>Sua biblioteca</h1>
                <div className="meta">{local.length} arquivo{local.length === 1 ? "" : "s"} local{local.length === 1 ? "" : "is"}</div>
              </div>
              {local.length === 0 ? (
                <div className="empty">
                  <h3>Nenhuma música local ainda</h3>
                  <p>Importe uma pasta ou arquivos de áudio pela barra lateral.</p>
                  <div style={{ marginTop: 14, display: "flex", gap: 8, justifyContent: "center" }}>
                    <button className="btn-ghost" onClick={importFolder}>Importar pasta</button>
                    <button className="btn-ghost" onClick={importFiles}>Importar arquivos</button>
                  </div>
                </div>
              ) : (
                <div className="tracklist">
                  {local.map((t, i) => (
                    <TrackRow key={t.id} t={t} i={i} onPlay={() => playQueue(local, i, "Biblioteca")} />
                  ))}
                </div>
              )}
            </>
          )}

          {view.kind === "liked" && (
            <>
              <div className="pl-header">
                <div className="pl-cover" style={{ background: "linear-gradient(135deg, #8b5cf6, #ec4899)" }}>
                  <svg viewBox="0 0 24 24" fill="currentColor" width={70} height={70}><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" /></svg>
                </div>
                <div className="pl-info">
                  <div className="pl-kind">Playlist</div>
                  <h1 className="pl-title">Músicas curtidas</h1>
                  <div className="pl-meta">{liked.length} músicas</div>
                </div>
              </div>
              {liked.length > 0 && (
                <>
                  <div className="action-bar">
                    <button className="btn-play" onClick={() => playQueue(liked, 0, "Curtidas")}>
                      <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                    </button>
                  </div>
                  <div className="tracklist">
                    {liked.map((t, i) => (
                      <TrackRow key={t.id} t={t} i={i} onPlay={() => playQueue(liked, i, "Curtidas")} />
                    ))}
                  </div>
                </>
              )}
              {liked.length === 0 && <div className="empty">Nenhuma música curtida ainda</div>}
            </>
          )}

          {view.kind === "top" && (() => {
            const top = topTracks(10);
            const totalMs = top.reduce((sum, e) => sum + e.totalMs, 0);
            return (
              <>
                <div className="pl-header">
                  <div className="pl-cover" style={{ background: "linear-gradient(135deg, #a855f7, #ec4899)" }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" width={70} height={70}><path d="M7 20h10M12 4v16M7 10l5-6 5 6" /></svg>
                  </div>
                  <div className="pl-info">
                    <div className="pl-kind">Suas estatísticas</div>
                    <h1 className="pl-title">Mais ouvidas</h1>
                    <div className="pl-meta">{top.length === 0 ? "Nenhuma ainda" : `Top ${top.length} · ${fmtDuration(totalMs)} ouvidos`}</div>
                  </div>
                </div>
                {top.length === 0 ? (
                  <div className="empty">Toque algumas músicas pra começar a contar.</div>
                ) : (
                  <div className="tracklist top-list">
                    {top.map((e, i) => {
                      const t = e.track as Track;
                      const isCur = current?.id === t.id;
                      return (
                        <div
                          key={`${t.source}:${t.id}`}
                          className={"trow top-row " + (isCur ? "playing" : "")}
                          onClick={() => { userStartedRef.current = true; setQueue({ tracks: [t], index: 0, label: "Mais ouvidas" }); }}
                        >
                          <div className="idx top-idx">{i + 1}</div>
                          <div className="art">{t.album?.images?.[0]?.url ? <img src={t.album.images[0].url} alt="" /> : null}</div>
                          <div className="tt">
                            <div className="nm">{t.name}</div>
                            <div className="ar">{t.artists.map((a) => a.name).join(", ")}</div>
                          </div>
                          <div className="al">{t.album?.name || ""}</div>
                          <div className="top-stats">
                            <div className="top-count">{e.count} {e.count === 1 ? "play" : "plays"}</div>
                            <div className="top-time">{fmtDuration(e.totalMs)}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            );
          })()}

          {view.kind === "playlist" && currentPlaylist && (
            <>
              <div className="pl-header">
                <div className="pl-cover">
                  {currentPlaylist.images?.[0]?.url ? <img src={currentPlaylist.images[0].url} alt="" /> : currentPlaylist.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="pl-info">
                  <div className="pl-kind">Playlist</div>
                  <h1 className="pl-title">{currentPlaylist.name}</h1>
                  {currentPlaylist.description && <div className="pl-desc" dangerouslySetInnerHTML={{ __html: currentPlaylist.description }} />}
                  <div className="pl-meta">
                    {currentPlaylist.owner ? `${currentPlaylist.owner} · ` : ""}{currentPlaylist.tracks.length} músicas
                  </div>
                </div>
              </div>
              <div className="action-bar">
                <button className="btn-play" onClick={() => playQueue(currentPlaylist.tracks, 0, currentPlaylist.name)}>
                  <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                </button>
                {playlists.some((p) => p.id === currentPlaylist.id) && (
                  <button className="btn-ghost" onClick={() => {
                    setConfirmState({
                      title: "Excluir playlist",
                      message: `Tem certeza que quer excluir "${currentPlaylist.name}"? Essa ação não pode ser desfeita.`,
                      danger: true,
                      onConfirm: async () => {
                        await window.pureza.lib.deletePlaylist(currentPlaylist.id);
                        setPlaylists(await window.pureza.lib.playlists());
                        setView({ kind: "home" });
                      },
                    });
                  }}>Excluir</button>
                )}
              </div>
              <div className="tracklist">
                {currentPlaylist.tracks.map((t, i) => (
                  <TrackRow key={t.id + i} t={t} i={i} onPlay={() => playQueue(currentPlaylist.tracks, i, currentPlaylist.name)} playlistId={playlists.some(p => p.id === currentPlaylist.id) ? currentPlaylist.id : undefined} />
                ))}
              </div>
            </>
          )}

          {view.kind === "album" && currentAlbum && (
            <>
              <div className="pl-header">
                <div className="pl-cover">
                  {currentAlbum.images?.[0]?.url ? <img src={currentAlbum.images[0].url} alt="" /> : "♫"}
                </div>
                <div className="pl-info">
                  <div className="pl-kind">Álbum</div>
                  <h1 className="pl-title">{currentAlbum.name}</h1>
                  <div className="pl-meta">
                    {currentAlbum.artists.map((a) => a.name).join(", ")}{currentAlbum.releaseDate ? ` · ${currentAlbum.releaseDate.slice(0, 4)}` : ""} · {currentAlbum.tracks.length} músicas
                  </div>
                </div>
              </div>
              <div className="action-bar">
                <button className="btn-play" onClick={() => playQueue(currentAlbum.tracks, 0, currentAlbum.name)}>
                  <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                </button>
              </div>
              <div className="tracklist">
                {currentAlbum.tracks.map((t, i) => (
                  <TrackRow key={t.id} t={t} i={i} onPlay={() => playQueue(currentAlbum.tracks, i, currentAlbum.name)} />
                ))}
              </div>
            </>
          )}

          {view.kind === "artist" && currentArtist && (
            <>
              <div className="pl-header">
                <div className="pl-cover" style={{ borderRadius: "50%" }}>
                  {currentArtist.info.images?.[0]?.url ? <img src={currentArtist.info.images[0].url} alt="" /> : currentArtist.info.name.slice(0, 1)}
                </div>
                <div className="pl-info">
                  <div className="pl-kind">Artista</div>
                  <h1 className="pl-title">{currentArtist.info.name}</h1>
                  <div className="pl-meta">
                    {(currentArtist.info.followers || 0).toLocaleString("pt-BR")} seguidores
                    {currentArtist.info.genres?.length ? ` · ${currentArtist.info.genres.slice(0, 3).join(", ")}` : ""}
                  </div>
                </div>
              </div>
              <div className="action-bar">
                <button className="btn-play" onClick={() => playQueue(currentArtist.top, 0, currentArtist.info.name)}>
                  <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                </button>
              </div>
              <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 12 }}>Populares</h2>
              <div className="tracklist">
                {currentArtist.top.map((t, i) => (
                  <TrackRow key={t.id} t={t} i={i} onPlay={() => playQueue(currentArtist.top, i, currentArtist.info.name)} />
                ))}
              </div>
            </>
          )}
        </main>
      </div>

      {/* PLAYER */}
      <div className="player">
        <div className="np-left">
          <div className="np-art">
            {artFor(current) ? <img src={artFor(current)} alt="" /> : null}
          </div>
          <div className="np-info">
            <div className="np-title">{current?.name || "—"}</div>
            <div className="np-artist">{current?.artists.map((a) => a.name).join(", ") || ""}</div>
          </div>
          {current && (
            <button
              className={"like " + (isLiked(current) ? "on" : "")}
              onClick={() => current && toggleLike(current)}
              style={{ background: "transparent", border: "none", cursor: "pointer", color: isLiked(current) ? "var(--brand)" : "var(--fg-dim)", opacity: 1 }}
              data-tip="Curtir"
            >
              <svg viewBox="0 0 24 24" fill={isLiked(current) ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2} width={16} height={16}>
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
              </svg>
            </button>
          )}
        </div>
        <div className="np-center">
          <div className="np-ctrls">
            <button className={"np-btn mode " + (shuffle ? "on" : "")} onClick={() => setShuffle(s => !s)} data-tip={shuffle ? "Aleatório: ligado" : "Aleatório: desligado"}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/></svg>
            </button>
            <button className="np-btn" onClick={prev} data-tip="Anterior"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h2v12H6zM10 12l9-6v12z" /></svg></button>
            <button className={"np-play " + (loading ? "loading" : "")} onClick={togglePlay} data-tip="Play/Pause">
              {loading ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><circle cx="12" cy="12" r="9" opacity=".3" /><path d="M12 3a9 9 0 0 1 9 9" /></svg>
              ) : playing ? (
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6"  y="10" width="2.6" height="4" rx="1.3">
                    <animate attributeName="y" values="10;4;10" dur="0.9s" repeatCount="indefinite" />
                    <animate attributeName="height" values="4;16;4" dur="0.9s" repeatCount="indefinite" />
                  </rect>
                  <rect x="10.7" y="7" width="2.6" height="10" rx="1.3">
                    <animate attributeName="y" values="7;3;7" dur="0.7s" repeatCount="indefinite" />
                    <animate attributeName="height" values="10;18;10" dur="0.7s" repeatCount="indefinite" />
                  </rect>
                  <rect x="15.4" y="9" width="2.6" height="6" rx="1.3">
                    <animate attributeName="y" values="9;5;9" dur="1.1s" repeatCount="indefinite" />
                    <animate attributeName="height" values="6;14;6" dur="1.1s" repeatCount="indefinite" />
                  </rect>
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
              )}
            </button>
            <button className="np-btn" onClick={next} data-tip="Próxima"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M16 6h2v12h-2zM14 12L5 6v12z" /></svg></button>
            <button
              className={"np-btn mode " + (repeat !== "off" ? "on" : "")}
              onClick={() => setRepeat(r => r === "off" ? "all" : r === "all" ? "one" : "off")}
              data-tip={repeat === "off" ? "Repetir: desligado" : repeat === "all" ? "Repetir: fila" : "Repetir: uma música"}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
              {repeat === "one" && <span className="badge-one">1</span>}
            </button>
          </div>
          <SeekBar
            position={position}
            duration={duration}
            onSeek={(ms) => {
              const a = activeEl(); if (!a) return;
              a.currentTime = ms / 1000;
              setPosition(ms);
            }}
          />
        </div>
        <div className="np-right">
          <div className="np-extra">
            <button
              className={"np-btn mode " + (crossfadeSec > 0 ? "on" : "")}
              onClick={(e) => { e.stopPropagation(); setCrossfadeMenu(v => !v); setSleepMenu(false); }}
              data-tip={crossfadeSec > 0 ? `Crossfade: ${crossfadeSec}s` : "Crossfade"}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M3 12c4 0 5-6 9-6s5 6 9 6"/><path d="M3 12c4 0 5 6 9 6s5-6 9-6"/></svg>
            </button>
            <button
              className={"np-btn mode " + (sleepEndAt || sleepEndOfTrack ? "on" : "")}
              onClick={(e) => { e.stopPropagation(); setSleepMenu(v => !v); setCrossfadeMenu(false); }}
              data-tip={
                sleepEndAt ? `Sleep: ${Math.ceil(sleepRemaining / 60000)}min`
                : sleepEndOfTrack ? "Sleep: fim da música"
                : "Sleep timer"
              }
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
              {(sleepEndAt || sleepEndOfTrack) && <span className="badge-one">{sleepEndAt ? Math.ceil(sleepRemaining / 60000) : "T"}</span>}
            </button>
          </div>
          <div className="vol">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path d="M11 5 6 9H2v6h4l5 4zM19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
            </svg>
            <VolumeSlider value={volume} onChange={setVolume} />
          </div>
        </div>
      </div>

      {/* hidden audio (duplo pra crossfade) */}
      <audio
        ref={audioRef}
        preload="none"
        onTimeUpdate={(e) => onTimeUpdate(e.currentTarget, "A")}
        onLoadedMetadata={(e) => { if (activeAudioRef.current === "A" && e.currentTarget.duration) setDuration(Math.round(e.currentTarget.duration * 1000)); }}
        onEnded={() => { if (activeAudioRef.current === "A") handleEnded(); }}
        onError={() => { if (activeAudioRef.current === "A") { setToast("Erro ao reproduzir"); setLoading(false); setPlaying(false); } }}
      />
      <audio
        ref={audioRefB}
        preload="none"
        onTimeUpdate={(e) => onTimeUpdate(e.currentTarget, "B")}
        onLoadedMetadata={(e) => { if (activeAudioRef.current === "B" && e.currentTarget.duration) setDuration(Math.round(e.currentTarget.duration * 1000)); }}
        onEnded={() => { if (activeAudioRef.current === "B") handleEnded(); }}
        onError={() => { if (activeAudioRef.current === "B") { setToast("Erro ao reproduzir"); setLoading(false); setPlaying(false); } }}
      />

      {/* Popover: Crossfade */}
      {crossfadeMenu && (
        <div className="popover cf-pop" onClick={(e) => e.stopPropagation()}>
          <div className="pop-title">Crossfade entre músicas</div>
          <div className="pop-sub">Suaviza a transição com overlap de áudio</div>
          <div className="pop-slider-row">
            <input
              type="range" min={0} max={12} step={1}
              value={crossfadeSec}
              onChange={(e) => setCrossfadeSec(parseInt(e.target.value))}
              style={{ ["--p" as any]: (crossfadeSec / 12) * 100 }}
            />
            <span className="pop-val">{crossfadeSec === 0 ? "off" : `${crossfadeSec}s`}</span>
          </div>
          <div className="pop-actions">
            <button className="btn-sec" onClick={() => setCrossfadeMenu(false)}>Fechar</button>
          </div>
        </div>
      )}

      {/* Popover: Sleep timer */}
      {sleepMenu && (
        <div className="popover sleep-pop" onClick={(e) => e.stopPropagation()}>
          <div className="pop-title">Sleep timer</div>
          <div className="pop-sub">Pausa a reprodução após um tempo</div>
          <div className="sleep-grid">
            {[5, 10, 15, 30, 45, 60].map(m => (
              <button key={m} className="sleep-opt" onClick={() => { setSleep(m); setSleepMenu(false); setToast(`Sleep em ${m} min`); }}>
                {m} min
              </button>
            ))}
            <button className="sleep-opt wide" onClick={() => { setSleepEndAt(null); setSleepEndOfTrack(true); setSleepMenu(false); setToast("Sleep ao fim da música"); }}>
              Fim desta música
            </button>
          </div>
          {(sleepEndAt || sleepEndOfTrack) && (
            <div className="pop-actions">
              <button className="btn-sec" onClick={() => { setSleep(null); setSleepMenu(false); setToast("Sleep cancelado"); }}>Cancelar timer</button>
            </div>
          )}
        </div>
      )}

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            className="toast"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
          >{toast}</motion.div>
        )}
      </AnimatePresence>

      {/* Modal de confirmação genérico */}
      {confirmState && (
        <div className="modal-scrim" onClick={() => setConfirmState(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>{confirmState.title}</h3>
            <p className="modal-msg">{confirmState.message}</p>
            <div className="modal-actions">
              <button className="btn-sec" onClick={() => setConfirmState(null)}>Cancelar</button>
              <button
                className={confirmState.danger ? "btn-danger" : "btn-pri"}
                autoFocus
                onClick={() => { confirmState.onConfirm(); setConfirmState(null); }}
              >Confirmar</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal tocar por link */}
      {modalLink && (
        <div className="modal-scrim" onClick={() => !linkLoading && setModalLink(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Tocar por link</h3>
            <input
              autoFocus
              placeholder="Cole a URL do YouTube"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !linkLoading) playFromLink(); }}
              disabled={linkLoading}
            />
            <div className="modal-actions">
              <button className="btn-sec" onClick={() => setModalLink(false)} disabled={linkLoading}>Cancelar</button>
              <button className="btn-pri" onClick={playFromLink} disabled={linkLoading}>
                {linkLoading ? "Resolvendo..." : "Tocar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal nova playlist */}
      {modalNew && (
        <div className="modal-scrim" onClick={() => setModalNew(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Nova playlist</h3>
            <input
              autoFocus
              placeholder="Nome da playlist"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") createPlaylist(); }}
            />
            <div className="modal-actions">
              <button className="btn-sec" onClick={() => setModalNew(false)}>Cancelar</button>
              <button className="btn-pri" onClick={createPlaylist}>Criar</button>
            </div>
          </div>
        </div>
      )}

      {/* Context menu */}
      {ctx && (
        <div className="ctx" style={{ left: ctx.x, top: ctx.y }} onClick={(e) => e.stopPropagation()}>
          <div className="ctx-item" onClick={() => { toggleLike(ctx.track); setCtx(null); }}>
            {isLiked(ctx.track) ? "Remover das curtidas" : "Adicionar às curtidas"}
          </div>
          {ctx.pid && (
            <div className="ctx-item" onClick={async () => {
              await window.pureza.lib.removeFromPlaylist(ctx.pid!, ctx.track.id);
              setPlaylists(await window.pureza.lib.playlists());
              setCtx(null); setToast("Removido da playlist");
            }}>Remover desta playlist</div>
          )}
          {playlists.length > 0 && <div className="ctx-sep" />}
          {playlists.length > 0 && <div className="ctx-sub">Adicionar à playlist</div>}
          {playlists.map((p) => (
            <div key={p.id} className="ctx-item" onClick={() => { addToPlaylist(p.id, ctx.track); setCtx(null); }}>{p.name}</div>
          ))}
          {ctx.track.source === "local" && (
            <>
              <div className="ctx-sep" />
              <div className="ctx-item" onClick={async () => {
                setLocal(await window.pureza.lib.removeLocal(ctx.track.id)); setCtx(null); setToast("Removido da biblioteca");
              }}>Remover da biblioteca</div>
            </>
          )}
        </div>
      )}
    </div>
    </>
  );
}

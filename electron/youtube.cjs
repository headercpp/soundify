// Resolve "artista - música" para URL de áudio completo via @distube/ytdl-core 5.x
let ytdlPromise = null;
function loadYtdl() {
  if (!ytdlPromise) ytdlPromise = import("@distube/ytdl-core").then(m => new m.Ytdl());
  return ytdlPromise;
}

const cache = new Map();

async function resolveAudio(query) {
  if (!query?.trim()) return { ok: false, error: "query vazia" };
  const key = query.toLowerCase().trim();
  if (cache.has(key)) {
    const cached = cache.get(key);
    if (Date.now() < cached.exp) return cached.val;
  }
  try {
    const ytdl = await loadYtdl();
    const results = await ytdl.search(query, { limit: 3 });
    if (!results?.length) return { ok: false, error: "nada encontrado no YouTube" };
    const best = results[0];
    const videoUrl = best.url || `https://www.youtube.com/watch?v=${best.id}`;

    const info = await ytdl.getInfo(videoUrl);
    const audioFormats = (info.formats || [])
      .filter((f) => f.hasAudio && !f.hasVideo && f.url)
      .sort((a, b) => (b.audioBitrate || b.bitrate || 0) - (a.audioBitrate || a.bitrate || 0));
    const url = audioFormats[0]?.url
      || (info.formats || []).find((f) => f.hasAudio && f.url)?.url;
    if (!url) return { ok: false, error: "sem formato audioonly" };

    const val = {
      ok: true,
      url,
      youtubeId: best.id,
      youtubeUrl: videoUrl,
      title: best.title,
      durationSec: best.lengthSeconds ? Number(best.lengthSeconds) : null,
      thumbnail: best.thumbnails?.[best.thumbnails.length - 1]?.url,
    };
    cache.set(key, { val, exp: Date.now() + 50 * 60_000 });
    return val;
  } catch (e) {
    console.error("[yt] resolveAudio error:", e?.message || e, e?.cause?.message || "");
    return { ok: false, error: String(e?.message || e) };
  }
}

async function resolveFromUrl(url) {
  if (!url?.trim()) return { ok: false, error: "URL vazia" };
  try {
    const ytdl = await loadYtdl();
    const info = await ytdl.getInfo(url);
    const vd = info.videoDetails || {};
    const audioFormats = (info.formats || [])
      .filter((f) => f.hasAudio && !f.hasVideo && f.url)
      .sort((a, b) => (b.audioBitrate || b.bitrate || 0) - (a.audioBitrate || a.bitrate || 0));
    const audioUrl = audioFormats[0]?.url
      || (info.formats || []).find((f) => f.hasAudio && f.url)?.url;
    if (!audioUrl) return { ok: false, error: "sem formato audioonly" };
    return {
      ok: true,
      url: audioUrl,
      youtubeId: vd.videoId,
      youtubeUrl: vd.video_url || url,
      title: vd.title,
      author: vd.author?.name || "",
      durationSec: vd.lengthSeconds ? Number(vd.lengthSeconds) : null,
      thumbnail: vd.thumbnails?.[vd.thumbnails.length - 1]?.url,
    };
  } catch (e) {
    console.error("[yt] resolveFromUrl error:", e?.message || e);
    return { ok: false, error: String(e?.message || e) };
  }
}

module.exports = { resolveAudio, resolveFromUrl };

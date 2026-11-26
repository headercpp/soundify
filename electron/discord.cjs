// Discord Rich Presence pro Soundify
// Para funcionar com arte/texto customizados, crie um app em https://discord.com/developers/applications
// e cole o Client ID em DISCORD_CLIENT_ID no .env. Sem isso usa um ID fake (não conecta).
let clientPromise = null;
let connected = false;
let lastSetAt = 0;

function load() {
  if (!clientPromise) {
    clientPromise = import("@xhayper/discord-rpc")
      .then(({ Client }) => {
        const clientId = process.env.DISCORD_CLIENT_ID || "1234567890123456789";
        const client = new Client({ clientId });
        client.on("ready", () => { connected = true; console.log("[discord] connected as", client.user?.username); });
        client.login().catch((e) => { console.log("[discord] login falhou:", e.message); });
        return client;
      })
      .catch((e) => { console.log("[discord] carregou falhou:", e.message); return null; });
  }
  return clientPromise;
}

async function setPlaying(track) {
  // Rate-limit: Discord permite ~5 updates/20s
  const now = Date.now();
  if (now - lastSetAt < 4000) return;
  lastSetAt = now;
  try {
    const client = await load();
    if (!client || !connected) return;
    const artist = track.artists?.map((a) => a.name).join(", ") || "Desconhecido";
    const albumArt = track.album?.images?.[0]?.url || null;
    const startTs = Math.floor(now / 1000);
    const endTs = track.durationMs ? Math.floor((now + track.durationMs) / 1000) : undefined;
    await client.user?.setActivity({
      type: 2, // LISTENING → "Ouvindo"
      details: (track.name || "Música").slice(0, 128),
      state: `por ${artist}`.slice(0, 128),
      largeImageKey: albumArt || "soundify",
      largeImageText: track.album?.name?.slice(0, 128) || "Soundify",
      smallImageKey: "play",
      smallImageText: "Tocando",
      startTimestamp: startTs,
      endTimestamp: endTs,
      instance: false,
    });
  } catch (e) { /* silencioso */ }
}

async function clear() {
  try {
    const client = await load();
    if (!client || !connected) return;
    await client.user?.clearActivity();
  } catch {}
}

module.exports = { setPlaying, clear };

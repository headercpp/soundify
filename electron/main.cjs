const { app, BrowserWindow, ipcMain, dialog, shell, nativeTheme } = require("electron");
nativeTheme.themeSource = "dark";
const path = require("path");
const fs = require("fs");
// Em produção, o .env é copiado para resources/ via extraResources
const envPath = app.isPackaged
  ? path.join(process.resourcesPath, ".env")
  : path.join(__dirname, "..", ".env");
require("dotenv").config({ path: envPath });

const spotify = require("./spotify.cjs");
const youtube = require("./youtube.cjs");
const library = require("./library.cjs");
const discord = require("./discord.cjs");

const isDev = process.env.NODE_ENV === "development";

let win;
function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    resizable: false,
    maximizable: false,
    fullscreenable: true,
    frame: false,
    show: false,
    backgroundColor: "#0f0f10",
    titleBarStyle: "hidden",
    icon: path.join(__dirname, "..", "build", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  win.setOpacity(0);
  if (isDev) {
    win.loadURL("http://localhost:5173");
    // win.webContents.openDevTools({ mode: "detach" });
  } else {
    win.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }
  // Mostra só quando o renderer avisar que pintou (via IPC "app:ready")
  let shown = false;
  const showWithFade = () => {
    if (shown || !win || win.isDestroyed()) return;
    shown = true;
    win.show();
    let o = 0;
    const id = setInterval(() => {
      o = Math.min(1, o + 0.06);
      if (win && !win.isDestroyed()) win.setOpacity(o);
      if (o >= 1) clearInterval(id);
    }, 16);
  };
  ipcMain.once("app:ready", showWithFade);
  // fallback: se o renderer não sinalizar em 4s, mostra assim mesmo
  setTimeout(showWithFade, 4000);
  if (process.env.FORCE_INTRO === "1") {
    win.webContents.once("did-finish-load", () => {
      win.webContents.executeJavaScript(`localStorage.removeItem("pm-intro-done"); location.reload();`);
    });
  }
}

app.whenReady().then(() => {
  library.init(app.getPath("userData"));
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

// ---------- window controls ----------
ipcMain.handle("win:minimize", () => win?.minimize());
ipcMain.handle("win:maximize", () => win?.setFullScreen(!win.isFullScreen()));
ipcMain.handle("win:close", () => win?.close());

// ---------- spotify ----------
ipcMain.handle("spotify:configured", () => spotify.isConfigured());
ipcMain.handle("spotify:search", (_e, q, type) => spotify.search(q, type));
ipcMain.handle("spotify:playlist", (_e, id) => spotify.getPlaylist(id));
ipcMain.handle("spotify:album", (_e, id) => spotify.getAlbum(id));
ipcMain.handle("spotify:featured", () => spotify.getFeatured());
ipcMain.handle("spotify:newReleases", () => spotify.getNewReleases());
ipcMain.handle("spotify:artist", (_e, id) => spotify.getArtist(id));
ipcMain.handle("spotify:artistTop", (_e, id) => spotify.getArtistTop(id));

// ---------- youtube (audio resolver) ----------
ipcMain.handle("yt:resolve", (_e, query) => youtube.resolveAudio(query));
ipcMain.handle("yt:resolveUrl", (_e, url) => youtube.resolveFromUrl(url));

// ---------- local library / playlists ----------
ipcMain.handle("lib:pickFolder", async () => {
  const r = await dialog.showOpenDialog(win, {
    properties: ["openDirectory"],
    title: "Escolha a pasta com suas músicas",
  });
  if (r.canceled || !r.filePaths[0]) return null;
  return library.scanFolder(r.filePaths[0]);
});
ipcMain.handle("lib:pickFiles", async () => {
  const r = await dialog.showOpenDialog(win, {
    properties: ["openFile", "multiSelections"],
    filters: [{ name: "Áudio", extensions: ["mp3", "m4a", "flac", "wav", "ogg", "opus"] }],
  });
  if (r.canceled || !r.filePaths.length) return null;
  return library.scanFiles(r.filePaths);
});
ipcMain.handle("lib:local", () => library.getLocal());
ipcMain.handle("lib:removeLocal", (_e, id) => library.removeLocal(id));

ipcMain.handle("lib:playlists", () => library.getPlaylists());
ipcMain.handle("lib:createPlaylist", (_e, name) => library.createPlaylist(name));
ipcMain.handle("lib:renamePlaylist", (_e, id, name) => library.renamePlaylist(id, name));
ipcMain.handle("lib:deletePlaylist", (_e, id) => library.deletePlaylist(id));
ipcMain.handle("lib:addToPlaylist", (_e, pid, track) => library.addToPlaylist(pid, track));
ipcMain.handle("lib:removeFromPlaylist", (_e, pid, trackId) => library.removeFromPlaylist(pid, trackId));

ipcMain.handle("lib:liked", () => library.getLiked());
ipcMain.handle("lib:toggleLike", (_e, track) => library.toggleLike(track));

ipcMain.handle("shell:open", (_e, url) => shell.openExternal(url));

// ---------- discord rich presence ----------
ipcMain.handle("discord:setPlaying", (_e, track) => discord.setPlaying(track));
ipcMain.handle("discord:clear", () => discord.clear());

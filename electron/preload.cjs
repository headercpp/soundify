const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("pureza", {
  window: {
    minimize: () => ipcRenderer.invoke("win:minimize"),
    maximize: () => ipcRenderer.invoke("win:maximize"),
    close: () => ipcRenderer.invoke("win:close"),
    ready: () => ipcRenderer.send("app:ready"),
  },
  spotify: {
    configured: () => ipcRenderer.invoke("spotify:configured"),
    search: (q, type) => ipcRenderer.invoke("spotify:search", q, type),
    playlist: (id) => ipcRenderer.invoke("spotify:playlist", id),
    album: (id) => ipcRenderer.invoke("spotify:album", id),
    featured: () => ipcRenderer.invoke("spotify:featured"),
    newReleases: () => ipcRenderer.invoke("spotify:newReleases"),
    artist: (id) => ipcRenderer.invoke("spotify:artist", id),
    artistTop: (id) => ipcRenderer.invoke("spotify:artistTop", id),
  },
  yt: {
    resolve: (q) => ipcRenderer.invoke("yt:resolve", q),
    resolveUrl: (url) => ipcRenderer.invoke("yt:resolveUrl", url),
  },
  lib: {
    pickFolder: () => ipcRenderer.invoke("lib:pickFolder"),
    pickFiles: () => ipcRenderer.invoke("lib:pickFiles"),
    local: () => ipcRenderer.invoke("lib:local"),
    removeLocal: (id) => ipcRenderer.invoke("lib:removeLocal", id),
    playlists: () => ipcRenderer.invoke("lib:playlists"),
    createPlaylist: (n) => ipcRenderer.invoke("lib:createPlaylist", n),
    renamePlaylist: (id, n) => ipcRenderer.invoke("lib:renamePlaylist", id, n),
    deletePlaylist: (id) => ipcRenderer.invoke("lib:deletePlaylist", id),
    addToPlaylist: (pid, t) => ipcRenderer.invoke("lib:addToPlaylist", pid, t),
    removeFromPlaylist: (pid, tid) => ipcRenderer.invoke("lib:removeFromPlaylist", pid, tid),
    liked: () => ipcRenderer.invoke("lib:liked"),
    toggleLike: (t) => ipcRenderer.invoke("lib:toggleLike", t),
  },
  shell: {
    openExternal: (url) => ipcRenderer.invoke("shell:open", url),
  },
  discord: {
    setPlaying: (track) => ipcRenderer.invoke("discord:setPlaying", track),
    clear: () => ipcRenderer.invoke("discord:clear"),
  },
});

# Soundify

Um player de música para Windows feito do zero, com visual inspirado nos melhores streamers e um foco em ser **leve, rápido e com os recursos que os usuários mais pedem**.

![Soundify](build/icon.png)

## Por que o Soundify

- **~56% menos RAM** que o Spotify em uso real (medido tocando a mesma música)
- **Instalador de 78 MB** — instala em segundos, sem admin
- **100% grátis, sem anúncios, sem rastreamento, sem mensalidade**
- **Open source** — o código está aqui, dá pra mexer, forkar e adaptar

## Recursos

- Busca, playlists, álbuns e artistas via API oficial do Spotify
- Reprodução via YouTube (resolve sob demanda, sem precisar de key)
- **Crossfade real** entre faixas (0–12s, overlap de áudio verdadeiro)
- **Sleep timer** (5/10/15/30/45/60 min ou fim da música)
- **Shuffle & repeat** (uma / fila / off)
- **Tocar por link** — cole uma URL do YouTube
- **Mais ouvidas** — top 10 pessoal com tempo total ouvido
- **Músicas curtidas** e **playlists locais**
- Importar pastas e arquivos de áudio (MP3/FLAC/M4A/WAV/OGG/OPUS)
- Volume slider e seek bar customizados, com tooltip estilo pill
- Equalizer animado no botão de play quando tocando
- Atalhos: play/pause (space), prev/next, etc.

## Instalar (usuário final)

Baixe o instalador na página de [Releases](../../releases/latest) e rode. Não precisa admin, instala por usuário.

## Rodar em desenvolvimento

```powershell
npm install
npm run dev
```

Sobe o Vite em `http://localhost:5173` e abre a janela Electron.

### Configurar Spotify (opcional, mas recomendado)

Sem isso o catálogo Spotify fica offline (músicas locais continuam tocando).

1. Entre em https://developer.spotify.com/dashboard e faça login
2. **Create app** → nome/descrição qualquer
3. **Redirect URI**: `http://localhost:5173/callback` (não é usado, mas o painel exige)
4. **APIs used**: marque **Web API**
5. Copie o **Client ID** e o **Client Secret**
6. Crie `.env` na raiz:

```
SPOTIFY_CLIENT_ID=cole_aqui
SPOTIFY_CLIENT_SECRET=cole_aqui
```

Usa o fluxo *Client Credentials* — nenhum usuário precisa logar na conta.

## Build do instalador

```powershell
npm run build
```

Instalador NSIS gerado em `release/Soundify-<versão>-setup.exe`.

## Stack

- **Electron 30** + **React 18** + **Vite 5** + **TypeScript**
- **framer-motion** para animações
- **@distube/ytdl-core** para resolver áudio do YouTube
- **music-metadata** para ler tags de arquivos locais
- **electron-builder** para empacotar (NSIS)

## Como funciona o playback

| Fonte | Como toca |
|---|---|
| Spotify (busca/playlist/álbum) | Metadados vêm da Spotify Web API. No play, o Electron resolve a mesma música no YouTube via `@distube/ytdl-core` e faz streaming. |
| Link do YouTube direto | Resolve a URL diretamente, sem passar pelo Spotify. |
| Arquivos locais | Tocam direto do disco (sem rede). |

Playlists próprias, curtidas e biblioteca local ficam em `%APPDATA%/Soundify/pureza-music.json`.

## Limitações honestas

- **Resolução YouTube** nem sempre acerta 100% — às vezes pega uma cover ou versão ao vivo. Catálogo é gigante, mas não é oficial.
- **URLs do YouTube expiram** em ~6h. Se uma música começar a dar erro, o app re-resolve na próxima vez.
- **Zona cinza legal**: usar YouTube como fonte de áudio viola o ToS deles. Para uso pessoal normalmente tranquilo; para distribuir comercialmente, não.
- Sem `.env` configurado, a parte Spotify fica offline — músicas locais continuam normalmente.

## Autor

Feito por **EduX**. Issues e PRs bem-vindos.

## Licença

MIT.

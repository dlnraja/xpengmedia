<div align="center">

# 🚗 XPENG Media Hub 💙

### *Le centre multimédia intelligent pour votre XPENG*

[![Live Demo](https://img.shields.io/badge/🌐_Live_Demo-XPENG_Media_Hub-00D9FF?style=for-the-badge&logo=google-chrome&logoColor=white)](https://dlnraja.github.io/xpengmedia/)
[![GitHub Pages](https://img.shields.io/badge/GitHub_Pages-Deployed-success?style=for-the-badge&logo=github)](https://dlnraja.github.io/xpengmedia/)
[![React](https://img.shields.io/badge/React-18.3-61DAFB?style=for-the-badge&logo=react)](https://reactjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-38B2AC?style=for-the-badge&logo=tailwind-css)](https://tailwindcss.com/)

**[🚀 Démo en direct](https://dlnraja.github.io/xpengmedia/)** • **[📖 Documentation](#-documentation-complète)** • **[🐛 Signaler un bug](https://github.com/dlnraja/xpengmedia/issues)**

---

### 214 services • 12 langues • 20 régions • IPTV/M3U • PWA • Mode clair/sombre • 100% responsive

![XPENG Media Hub](https://img.shields.io/badge/Status-Production-brightgreen?style=flat-square)
![Version](https://img.shields.io/badge/Version-2.1.0-blue?style=flat-square)
![Licence](https://img.shields.io/badge/Licence-MIT-yellow?style=flat-square)

</div>

---

## 📖 À propos

**XPENG Media Hub** est une application web moderne et élégante conçue pour centraliser l'accès à tous vos services de streaming, musique, jeux et autres contenus multimédias directement depuis le navigateur de votre véhicule XPENG.

Inspirée de l'interface **XPENG XOS**, cette application offre une expérience utilisateur fluide, intuitive et parfaitement optimisée pour les écrans tactiles automobiles (G6, G9, P7, P5).

### 🎯 Objectifs

- ✅ **Centralisation** : Tous vos services au même endroit
- ✅ **Simplicité** : Interface intuitive et rapide
- ✅ **Adaptabilité** : Contenu adapté à votre région
- ✅ **Performance** : Chargement ultra-rapide
- ✅ **Élégance** : Design moderne et cohérent XPENG

---

## 🚘 In-car streaming, IPTV & compatibility

> 🇫🇷 Résumé : lecteur M3U/IPTV avec bascule automatique entre sources, ouverture intelligente des services (lecteur officiel intégré, onglet, site mobile, appli, QR code vers le téléphone), page de diagnostic Widevine/DRM, interface tactile et clavier/volant adaptée à la voiture, installation en appli (PWA). Aucun contournement de DRM ni de protections des sites.

### What works where (and why)

Netflix, Disney+, Prime Video, Max, Apple TV+, Canal+ and similar services:

- **refuse to be shown inside another site** (`X-Frame-Options` / CSP `frame-ancestors`), so no web page can embed them in an iframe or webview;
- **need Widevine DRM** (EME) in the browser to play. Without Widevine they open but will not play. With Widevine L3 (software) some limit quality to SD/720p; L1 (hardware) gives HD and above;
- decide themselves which browsers they support.

This hub does **not** try to get around any of that: no header-stripping proxy, no DRM circumvention, no user-agent spoofing. Instead it opens each service the best legal way and tells you clearly when the car browser lacks what the service needs.

| Service | Inside the hub | DRM |
|---|---|---|
| YouTube | Videos and playlists via the official embed player (youtube-nocookie) | none (paid movies: Widevine) |
| Twitch | Channels and VODs via the official player | none |
| Dailymotion, Vimeo | Videos via the official embed player | none |
| Spotify, Deezer, SoundCloud, Apple Music | Tracks/albums/playlists via official widgets | Spotify web player and Apple Music full playback: Widevine |
| Netflix, Disney+, Prime Video, Max, Apple TV+, Paramount+, CANAL+, Molotov, Crunchyroll | Own page only (top-level) | Widevine |

Open **Compatibility** (`#/compat`) in the car to see what *this* browser supports: Widevine / PlayReady / ClearKey with robustness level, codecs (H.264, HEVC, VP9, AV1, AAC, E-AC-3...), MSE, native HLS, fullscreen, Picture-in-Picture, Wake Lock, Media Session, Remote Playback (Cast), Presentation API, PWA support, touch and screen size. "Copy the report" gives a JSON dump to share in an issue.

### Launch chain (fallbacks)

Every external link goes through a launcher. A **tap** runs the chain automatically, a **long press** shows every option:

1. **Official embed** when the service allows it (YouTube, Twitch, Dailymotion, Vimeo, Spotify, Deezer, SoundCloud, Apple Music). If the player does not load within 10 s, the next step runs.
2. **This tab** (top-level navigation; safest in single-tab car browsers).
3. **New tab** (if the browser blocks the pop-up, it falls back to this tab automatically). Can be made the default on the Compatibility page.
4. **Mobile site** (e.g. m.youtube.com, m.twitch.tv).
5. **Android app link** (`intent://...;package=...;S.browser_fallback_url=...`), useful when the car OS can open installed apps; it falls back to the website otherwise.
6. **QR code hand-off**: scan with your phone, then use the service's own Cast / AirPlay button or screen mirroring if the car supports it. The QR code is generated locally (no third-party API).

For Widevine services, the launcher first checks EME. If Widevine is missing it shows a warning with the options above instead of silently opening a page that will not play (can be disabled).

### IPTV / M3U player (`#/iptv`)

- Import a playlist **by link, file, paste, clipboard**, or from the phone: open `https://dlnraja.github.io/xpengmedia/#/iptv?src=<playlist URL>` (e.g. from a QR code), or share a link to the installed app.
- Parser handles `#EXTM3U url-tvg/x-tvg-url`, `#EXTINF` attributes (`tvg-id`, `tvg-name`, `tvg-logo`, `group-title`, `http-user-agent`, `http-referrer`), `#EXTGRP`, `#EXTVLCOPT`, relative URLs, BOM/CRLF, commas inside quoted attributes.
- **Multi-source channels**: entries with the same `tvg-id` (or the same name once "HD", "FHD", "(backup)"... are removed) are merged; the player fails over between them.
- **Playback chain per source**: hls.js (MSE) → native HLS → plain `<video>`; bounded retries with backoff (1.5 s, 4 s), start timeout (15 s), stall detection (12 s), failing streams remembered for 30 min and tried last, mixed-content (`http://` stream on the `https://` site) and CORS detected with a clear message. When nothing works, links to open the stream in VLC / another player app.
- Groups, favourites, search, long-press menu (favourite, copy link, retry), swipe left/right on the video to change channel, previous/next and next-source buttons, fullscreen, Picture-in-Picture, Cast (Remote Playback API), Media Session (car / steering-wheel media keys when the browser forwards them), `ChannelUp/Down` and media keys, screen Wake Lock while playing.
- Playlists are stored in this browser only (large ones by URL). Nothing is uploaded.
- **Free public channels**: optional one-tap import of the [iptv-org](https://github.com/iptv-org/iptv) country lists (Unlicense; links to streams that broadcasters make freely available). Nothing is bundled or auto-imported.
- Optional **relay template** (`https://your-relay/?url={url}`) for your *own* streams whose server does not send CORS headers. Empty by default; no public proxy is used.
- Only use playlists you are allowed to watch.

The previous standalone player (`iptv-player.html`) is still available and now links to the new one.

### Car-friendly UI

- Touch targets of 48-64 px, spacing for taps in a moving car, repeated taps within 600 ms ignored, confirmation on destructive actions.
- No hover-only controls on touch screens; long-press menus; swipe gestures.
- **D-pad / steering-wheel / keyboard navigation**: arrow keys move focus spatially, Enter activates, Escape / Back closes sheets or goes back; large focus ring.
- Day / night / automatic theme (follows `prefers-color-scheme`), high-contrast mode, three text sizes; larger base font on wide car displays (≥1600 px and ≥2300 px).
- The compact "landscape" layout now only applies to phones held sideways (`max-height: 540px`); car displays get the full-size layout.
- Safe-driving notice on video screens (informational, dismissible per session).
- Fast first load: IPTV, Compatibility, launcher and hls.js load on demand; vendor chunks are cached separately.
- **PWA**: manifest, icons, offline app shell (service worker only caches the hub itself, never streams or other sites), shortcuts, share target.

### Testing on car screens (QA only)

- `npm test` runs unit tests (M3U parser, launch plans, failover helpers, translations).
- `npm run test:e2e` runs Playwright on car-sized profiles (`src/lib/deviceProfiles.ts`): XPENG 2.5K and 1080p (approx.), generic 720p, Tesla Model 3/Y and S/X (approx.), Android Automotive portrait and wide, phone. Profiles change viewport, pixel ratio and touch only; they never change the user agent. Screenshots land in `test-results/screens/` and are uploaded by the *Car screen E2E* workflow.
- The Compatibility page has a **screen simulator** that previews the hub at those sizes in a same-origin frame.

---

## ✨ Fonctionnalités principales

### 🌍 **Multi-régional et multilingue**
- **10 langues** complètes avec traduction automatique
- **Détection automatique** de la langue et région du navigateur
- **Filtrage intelligent** : Seuls les services disponibles dans votre région
- **Suggestions de régions** basées sur la proximité géographique

### 📺 **214 services organisés**
- **🎬 Vidéo** : 85+ services (Netflix, Disney+, Prime Video...)
- **🎵 Musique** : 45+ services (Spotify, Apple Music, Deezer...)
- **🎮 Jeux** : 35+ services (Steam, GeForce NOW, Xbox Cloud...)
- **🔋 Recharge** : 20+ services (ABRP, Chargemap, Tesla Supercharger...)
- **🌐 Services web** : 25+ services (Gmail, Drive, WeChat...)

### 🎨 **Design XPENG**
- **Thème clair/sombre** avec transition fluide
- **Gradients cyan/blue** signature XPENG
- **Icônes uniformes** avec design cohérent
- **Animations fluides** avec Framer Motion
- **Mode paysage optimisé** pour écran automobile

### 📱 **Responsive & Optimisé**
- **Portrait** : 5 colonnes, interface compacte
- **Paysage** : 8 colonnes, aucun scroll nécessaire
- **Mobile** : Touch-friendly, gestes intuitifs
- **Desktop** : Expérience complète avec hover effects

---

## 🌍 Régions supportées

<div align="center">

### 20 régions • 6 groupes • Suggestions intelligentes

</div>

### **🌍 Global / International**
- **Langue** : Anglais (EN)
- **Services** : 150+ services universels
- **Description** : Services accessibles partout dans le monde

---

### **🇪🇺 Europe de l'Ouest** (Langues latines)

| Pays | Drapeau | Langues | Voisins | Services spécifiques |
|------|---------|---------|---------|----------------------|
| **France** | 🇫🇷 | Français | 🇧🇪 🇨🇭 🇪🇸 🇮🇹 🇩🇪 | Canal+, Molotov, France TV, RTL Play |
| **Espagne** | 🇪🇸 | Espagnol | 🇫🇷 | Services ES |
| **Italie** | 🇮🇹 | Italien | 🇫🇷 🇨🇭 🇦🇹 | Services IT |
| **Belgique** | 🇧🇪 | NL + FR | 🇫🇷 🇳🇱 🇩🇪 | RTBF Auvio, RTL Play, Pickx |

---

### **🇪🇺 Europe du Nord** (Langues germaniques)

| Pays | Drapeau | Langues | Voisins | Services spécifiques |
|------|---------|---------|---------|----------------------|
| **Allemagne** | 🇩🇪 | Allemand | 🇦🇹 🇨🇭 🇳🇱 🇧🇪 🇫🇷 | ARD, ZDF, RTL+, DAZN DE |
| **Autriche** | 🇦🇹 | Allemand | 🇩🇪 🇨🇭 🇮🇹 | Services AT |
| **Suisse** | 🇨🇭 | DE + FR + IT | 🇫🇷 🇩🇪 🇦🇹 🇮🇹 | RTS Play, Play Suisse |
| **Pays-Bas** | 🇳🇱 | Néerlandais | 🇧🇪 🇩🇪 | Services NL |

---

### **🇪🇺 Europe du Nord** (Scandinavie)

| Pays | Drapeau | Langues | Voisins | Services spécifiques |
|------|---------|---------|---------|----------------------|
| **Suède** | 🇸🇪 | Suédois | 🇳🇴 🇩🇰 | Services SE |
| **Norvège** | 🇳🇴 | Norvégien | 🇸🇪 🇩🇰 | Services NO |
| **Danemark** | 🇩🇰 | Danois | 🇸🇪 🇳🇴 🇩🇪 | Services DK |

---

### **🌎 Pays anglophones**

| Pays | Drapeau | Langues | Voisins | Services spécifiques |
|------|---------|---------|---------|----------------------|
| **Royaume-Uni** | 🇬🇧 | Anglais | - | BBC iPlayer, Channel 4, ITV Hub |
| **États-Unis** | 🇺🇸 | Anglais | - | Hulu, Peacock, ESPN+, HBO Max |
| **Australie** | 🇦🇺 | Anglais | - | Stan, 9Now, 10 Play, ABC iView |
| **Singapour** | 🇸🇬 | EN + ZH | 🇨🇳 | Services SG + Asie |

---

### **🌏 Moyen-Orient**

| Pays | Drapeau | Langues | Voisins | Services spécifiques |
|------|---------|---------|---------|----------------------|
| **Émirats Arabes Unis** | 🇦🇪 | Arabe | 🇶🇦 | OSN, Shahid |
| **Qatar** | 🇶🇦 | Arabe | 🇦🇪 | Services QA |
| **Israël** | 🇮🇱 | Hébreu + AR | - | Services IL |

---

### **🇨🇳 Asie**

| Pays | Drapeau | Langues | Voisins | Services spécifiques |
|------|---------|---------|---------|----------------------|
| **Chine** | 🇨🇳 | Chinois | 🇸🇬 | Bilibili, iQIYI, Youku, WeChat, Weibo, Tencent Video, Mango TV, Douyin, DingTalk |

---

## 🗣️ Langues supportées

<div align="center">

### 10 langues • Traduction complète de l'interface • Détection automatique

</div>

| Langue | Code | Région(s) principale(s) | Statut |
|--------|------|-------------------------|--------|
| **Anglais** | EN | 🌍 Global, 🇬🇧 UK, 🇺🇸 USA, 🇦🇺 AU, 🇸🇬 SG | ✅ Complète |
| **Français** | FR | 🇫🇷 France, 🇧🇪 Belgique, 🇨🇭 Suisse | ✅ Complète |
| **Allemand** | DE | 🇩🇪 Allemagne, 🇦🇹 Autriche, 🇨🇭 Suisse | ✅ Complète |
| **Espagnol** | ES | 🇪🇸 Espagne | ✅ Complète |
| **Italien** | IT | 🇮🇹 Italie, 🇨🇭 Suisse | ✅ Complète |
| **Néerlandais** | NL | 🇳🇱 Pays-Bas, 🇧🇪 Belgique | ✅ Complète |
| **Suédois** | SV | 🇸🇪 Suède | ✅ Complète |
| **Norvégien** | NO | 🇳🇴 Norvège | ✅ Complète |
| **Danois** | DA | 🇩🇰 Danemark | ✅ Complète |
| **Chinois** | ZH | 🇨🇳 Chine, 🇸🇬 Singapour | ✅ Complète |
| **Arabe** | AR | 🇦🇪 UAE, 🇶🇦 Qatar, 🇮🇱 Israël | ✅ Complète |
| **Hébreu** | HE | 🇮🇱 Israël | ✅ Complète |

### Traductions disponibles

- 🏠 Navigation : Accueil, Vidéos, Musique, Jeux
- 🔍 Interface : Recherche, Filtres, Sélection région
- ⭐ Favoris : Gestion, Ajout, Suppression
- 🎨 Thème : Mode clair/sombre
- 📝 Descriptions : Titres, sous-titres, catégories

---

## 📺 Liste complète des services

<div align="center">

### 214 services • 5 catégories • Organisés par région

</div>

### 🎬 **Vidéo & Streaming** (85+ services)

#### **Streaming Global**
- **Netflix** - Leader mondial du streaming
- **Disney+** - Marvel, Star Wars, Pixar, Disney
- **Amazon Prime Video** - Films, séries, contenus originaux
- **YouTube** - Vidéos gratuites et Premium
- **Apple TV+** - Contenus originaux Apple
- **Twitch** - Streaming en direct et gaming

#### **Streaming Anime & Asie**
- **Crunchyroll** - Anime légal #1 mondial
- **Anime Digital Network (ADN)** - Anime français
- **HIDIVE** - Anime indépendant
- **Wakanim** - Anime Europe
- **Bilibili** - Plateforme chinoise anime/gaming
- **iQIYI** - Streaming chinois
- **Youku** - Vidéos chinoises
- **Tencent Video** - Streaming Tencent
- **Mango TV** - TV chinoise
- **Douyin** - TikTok chinois

#### **Streaming Europe**
- **Canal+ (MyCanal)** - Premium français
- **Molotov TV** - TV française gratuite
- **France TV** - TV publique française
- **RTBF Auvio** - TV belge francophone
- **RTL Play** - Streaming belge
- **Pickx** - TV belge
- **RTS Play** - TV suisse romande
- **Play Suisse** - Streaming suisse
- **Arte** - Culture franco-allemande
- **6play** - M6 replay
- **TF1+** - TF1 replay
- **ARD Mediathek** - TV publique allemande
- **ZDF** - TV publique allemande
- **BBC iPlayer** - TV britannique
- **ITV Hub** - TV britannique
- **Channel 4** - TV britannique

#### **Streaming Amérique du Nord**
- **Hulu** - Streaming US
- **Peacock** - NBCUniversal
- **Paramount+** - ViacomCBS
- **HBO Max** - Warner Bros
- **ESPN+** - Sport US
- **Showtime** - Premium US

#### **Streaming Australie**
- **Stan** - Streaming australien
- **9Now** - TV australienne
- **10 Play** - TV australienne
- **ABC iView** - TV publique australienne
- **SBS On Demand** - TV multiculturelle australienne

#### **Sport**
- **DAZN** - Sport en streaming
- **Eurosport Player** - Sport européen
- **beIN Sports** - Sport international
- **RMC Sport** - Sport français

#### **TV en direct & Info**
- **Free TV+** - TV gratuite Free
- **TV Mucho** - TV européenne
- **Pluto TV** - TV gratuite
- **BFM TV** - Info française
- **LCI** - Info TF1
- **CNews** - Info continue

---

### 🎵 **Musique & Audio** (45+ services)

#### **Streaming Musical**
- **Spotify** - Leader mondial
- **Apple Music** - Musique Apple
- **YouTube Music** - Google Music
- **Deezer** - Musique française
- **TIDAL** - HiFi audio
- **Amazon Music** - Music Amazon
- **Qobuz** - HiFi streaming

#### **Musique Asie**
- **QQ Music** - Musique chinoise
- **NetEase Cloud Music** - Streaming chinois

#### **Podcasts & Radio**
- **Podcast Addict** - Podcasts
- **TuneIn** - Radio mondiale
- **Radio France** - Radios françaises

---

### 🎮 **Jeux & Cloud Gaming** (35+ services)

#### **Stores & Launchers**
- **Steam** - Store PC #1
- **Epic Games Store** - Epic Games
- **GOG** - Jeux DRM-free
- **Battle.net** - Blizzard games
- **Ubisoft Connect** - Ubisoft
- **EA App** - Electronic Arts
- **Xbox** - Microsoft Gaming
- **PlayStation Store** - Sony Gaming
- **Nintendo eShop** - Nintendo

#### **Cloud Gaming**
- **GeForce NOW** - NVIDIA cloud
- **Xbox Cloud Gaming** - Microsoft
- **PlayStation Plus Cloud** - Sony
- **Amazon Luna** - Amazon cloud
- **Boosteroid** - Cloud européen
- **Shadow** - PC cloud
- **Blacknut** - Cloud familial

#### **Plateformes Mobile**
- **Google Play Games** - Android games
- **Apple Arcade** - iOS gaming

---

### 🔋 **Recharge & Navigation** (20+ services)

#### **Planification de recharge**
- **A Better Routeplanner (ABRP)** - Planification VE
- **Chargemap** - Bornes Europe
- **PlugShare** - Bornes mondiales
- **ChargePoint** - Réseau US/EU
- **Electromaps** - Bornes Europe

#### **Réseaux de recharge**
- **Tesla Supercharger** - Réseau Tesla
- **XPENG Supercharging** - Réseau XPENG
- **Ionity** - Réseau européen
- **Fastned** - Bornes rapides EU
- **Allego** - Bornes Europe

#### **Navigation**
- **Waze** - Navigation communautaire
- **Google Maps** - Maps Google
- **Apple Plans** - Maps Apple
- **HERE WeGo** - Navigation HERE

---

### 🌐 **Services Web & Productivité** (25+ services)

#### **Email & Communication**
- **Gmail** - Email Google
- **Outlook** - Email Microsoft
- **ProtonMail** - Email sécurisé
- **WeChat** - Messagerie chinoise
- **Weibo** - Social chinois
- **WhatsApp Web** - Messagerie
- **Telegram Web** - Messagerie

#### **Cloud & Stockage**
- **Google Drive** - Cloud Google
- **OneDrive** - Cloud Microsoft
- **Dropbox** - Cloud storage
- **iCloud** - Cloud Apple

#### **Productivité**
- **Google Docs** - Documents Google
- **Microsoft 365** - Suite Office
- **Notion** - Notes & organisation
- **Trello** - Gestion de projet
- **Slack** - Communication équipe
- **Zoom** - Visioconférence
- **DingTalk** - Productivité Alibaba

#### **Autres**
- **ChatGPT** - IA conversationnelle
- **GitHub** - Code & développement
- **Stack Overflow** - Q&A développeurs

---

## 📊 Statistiques

<div align="center">

| Catégorie | Nombre de services | % du total |
|-----------|-------------------|------------|
| 🎬 **Vidéo** | 85+ | 40% |
| 🎵 **Musique** | 45+ | 21% |
| 🎮 **Jeux** | 35+ | 16% |
| 🔋 **Recharge** | 20+ | 9% |
| 🌐 **Web** | 25+ | 12% |
| **TOTAL** | **214** | **100%** |

</div>

---

## 🛠️ Technologies utilisées

### **Frontend**
- **React 18.3** - Bibliothèque UI moderne
- **TypeScript 5.6** - Typage statique
- **Vite 7.0** - Build tool ultra-rapide
- **Tailwind CSS 3.4** - Styling utility-first

### **Libraries**
- **Framer Motion** - Animations fluides
- **React Router 7.0** - Navigation SPA
- **Heroicons** - Icônes SVG
- **Lucide React** - Icônes complémentaires

### **Outils**
- **ESLint** - Linting code
- **PostCSS** - Transformation CSS
- **gh-pages** - Déploiement automatique

---

## 🚀 Installation et développement

### **Prérequis**
- Node.js 18+ 
- npm ou yarn
- Git

### **Installation locale**

```bash
# 1. Cloner le dépôt
git clone https://github.com/dlnraja/xpengmedia.git
cd xpengmedia

# 2. Installer les dépendances
npm install

# 3. Lancer le serveur de développement
npm run dev

# 4. Ouvrir dans le navigateur
# http://localhost:5173
```

### **Build production**

```bash
# Build optimisé
npm run build

# Prévisualiser le build
npm run preview

# Déployer sur GitHub Pages
npm run deploy
```

---

## 📂 Structure du projet

```
xpengmedia/
├── public/                  # Fichiers statiques
├── src/
│   ├── components/         # Composants React
│   │   ├── favorites/      # Gestion des favoris
│   │   ├── icons/          # PlatformIcon
│   │   ├── locale/         # LocaleSelector
│   │   ├── modals/         # Modales
│   │   ├── platforms/      # EditablePlatformCard
│   │   └── ui/             # Composants UI
│   ├── context/            # React Context
│   │   ├── FavoritesContext.tsx
│   │   ├── LocaleContext.tsx
│   │   └── ThemeContext.tsx
│   ├── data/
│   │   ├── platforms.ts    # 214 services
│   │   └── regionsMetadata.ts  # Métadonnées régions
│   ├── hooks/              # Custom hooks
│   │   └── useSmartFavorites.ts
│   ├── pages/              # Pages
│   │   └── HomePage.tsx
│   ├── App.tsx
│   ├── main.tsx
│   └── index.css
├── REGIONAL_SYSTEM.md      # Doc système régional
├── LOGOS_GUIDE.md          # Guide logos
├── README.md               # Ce fichier
├── package.json
├── vite.config.ts
└── tailwind.config.js
```

---

## 🗺️ Roadmap

### ✅ Version 2.1 (Actuelle)
- [x] 214 services disponibles
- [x] 10 langues complètes
- [x] Système de régionalisation dynamique
- [x] Groupes régionaux intelligents
- [x] Suggestions de régions basées sur proximité
- [x] Support logos réels (URLs + emojis)
- [x] Changement langue instantané

### 🔄 Version 2.2 (Prochaine)
- [ ] Intégration logos réels pour tous les services
- [ ] Sections dans LocaleSelector (Global, Suggérés, Autres)
- [ ] Badges nombre de services par région
- [ ] PWA (Progressive Web App)
- [ ] Mode hors-ligne

### 🚀 Version 3.0 (Futur)
- [ ] Intégration API XPENG
- [ ] Commandes vocales
- [ ] Widgets personnalisables
- [ ] Mode multi-utilisateurs
- [ ] Synchronisation cloud

---

## 📝 Changelog

### **v2.1.0** - 2025-01-12 ✨ Régionalisation & Logos

#### 🆕 Nouvelles fonctionnalités
- **Système de régionalisation dynamique** : Métadonnées complètes pour 20 régions
- **Groupes régionaux** : 5 groupes (Europe Ouest, Nord, Scandinave, Anglophone, Asie, Moyen-Orient)
- **Suggestions intelligentes** : Basées sur voisins géographiques et linguistiques
- **Support logos réels** : PlatformIcon accepte URLs + emojis
- **RTL Play Belgique** : Ajout service belge
- **Changement langue instantané** : Plus besoin de rafraîchir

#### 🔧 Corrections
- **Uniformisation complète** : Toutes les cards même taille (Favoris, Catégories)
- **Séparation Chine** : Global exclut maintenant china et asia
- **Icônes homogènes** : Taille, padding, gap uniformes partout

#### 📚 Documentation
- **REGIONAL_SYSTEM.md** : Guide complet système régional (695 lignes)
- **LOGOS_GUIDE.md** : Guide remplacement emojis par logos
- **README mis à jour** : Listes complètes services, pays, langues

---

### **v2.0.0** - 2025-01-11 ✨ Version majeure

#### 🆕 Nouvelles fonctionnalités
- **Système d'icônes uniforme** : PlatformIcon avec gradients
- **Mode paysage optimisé** : 8 colonnes, navbar compacte
- **7 nouvelles langues** : IT, NL, SV, NO, DA, AR, HE
- **Services chinois** : Youku, Douyin, Mango TV, WeChat, Weibo, DingTalk
- **Services anime** : HIDIVE, Wakanim

#### 🔧 Corrections
- **Free TV+ remplace Oqee**
- **3 doublons supprimés**
- **9 URLs nettoyées**

---

## 🤝 Contribution

Les contributions sont les bienvenues ! 

### **Ajouter un service**
1. Modifiez `src/data/platforms.ts`
2. Suivez la structure existante
3. Créez une Pull Request

### **Signaler un bug**
- [Créer une issue](https://github.com/dlnraja/xpengmedia/issues)

---

## 📄 Licence

Ce projet est sous licence **MIT**.

---

## 👨‍💻 Auteur

**dlnraja**

- GitHub: [@dlnraja](https://github.com/dlnraja)
- Projet: [XPENG Media Hub](https://github.com/dlnraja/xpengmedia)
- Demo: [https://dlnraja.github.io/xpengmedia/](https://dlnraja.github.io/xpengmedia/)

---

## 🙏 Remerciements

- **XPENG Motors** pour l'inspiration du design XOS
- **React Team** pour l'excellente bibliothèque
- **Communauté open-source** pour les outils

---

<div align="center">

### ⭐ Si ce projet vous plaît, n'hésitez pas à le star ! ⭐

**Fait avec 💙 pour les conducteurs XPENG 🚗**

[![GitHub stars](https://img.shields.io/github/stars/dlnraja/xpengmedia?style=social)](https://github.com/dlnraja/xpengmedia/stargazers)

[⬆ Retour en haut](#-xpeng-media-hub-)

</div>

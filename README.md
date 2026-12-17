# MeloVerse

**Your Music. Your Universe.**

MeloVerse is a free, static music discovery and internet-radio progressive web app. It is designed for GitHub Pages and does not require a database, backend server, account system, or paid API key.

## Included features

- Music search and track metadata/artwork using the iTunes Search API.
- Short track previews when the catalogue makes a preview available.
- Internet radio directory discovery using Radio Browser.
- Play/pause, previous/next, seek and volume controls.
- Favourites and recently played stored locally in the visitor's browser.
- Responsive mobile-first layout.
- PWA manifest, installable app icons and service worker for offline app-shell caching.
- No database and no API key required.

## API configuration — where to change it

Open **`config.js`** in the repository. This is the single place for the public API endpoints and result limits:

```js
window.MELOVERSE_CONFIG = {
  musicSearchEndpoint: "https://itunes.apple.com/search",
  radioDirectoryEndpoint: "https://de1.api.radio-browser.info/json/stations/search",
  musicSearchLimit: 30,
  homeSearchTerm: "global hits",
  radioLimit: 30
};
```

The app currently needs no API key. If you later add a provider that requires a private key, do **not** paste that key into `config.js`, `app.js`, or any public GitHub file. A static-only website cannot securely hide a secret key. Use a server-side proxy or a provider that supports safe public access.

## No database

Favourites and recently played tracks are saved in the browser's `localStorage`. They stay on that browser/device and are not synced between devices. Clearing browser site data can erase them. No personal account or database is used.

## Publish with GitHub Pages

1. Upload all files and folders in this project to the root of the repository `maestrorasmus05-cloud/MeloVerse-`.
2. Open the repository on GitHub.
3. Go to **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Choose branch **main** and folder **/(root)**, then Save.
6. Wait for the Pages deployment workflow to finish. Your site will be available at the repository's GitHub Pages address.

## Install on Android

1. Open the deployed HTTPS website in Chrome.
2. Open the browser menu.
3. Choose **Install app** or **Add to Home screen** (the exact wording depends on Chrome).
4. Launch MeloVerse from the new home-screen icon.

The service worker caches the app shell. Music search and live radio still require an internet connection. Browser support and install prompts vary.

## Important music rights note

MeloVerse links to third-party catalogue previews and radio streams. Availability and playback rights are controlled by each provider, station, and rights holder. This app does not download or re-host music. Do not assume a preview or radio stream is licensed for redistribution or commercial use.

## Run locally

Because browser PWA features require a web origin, serve the folder with any static web server. For example, with Node.js installed:

```bash
npx serve .
```

Then open the local address shown by the server.

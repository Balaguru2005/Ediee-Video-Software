# Open Video Editor

A free, open-source video editor that runs in the browser and, through Tauri, on the desktop. Projects, media and AI processing stay on your device. No account, watermark, subscription or paid effects. (The name is temporary.)

## Run it

Needs Node 22 or newer and a current version of Chrome or Edge.

```
npm install
npm run dev              # http://localhost:5173
npm run build:web        # static site in apps/web/dist
```

The desktop app needs extra tools: see [docs/DESKTOP.md](docs/DESKTOP.md).

## Check it

```
npm run typecheck
npm run lint
npm test                 # unit tests
npm run test:e2e         # real Chrome, real codecs; start `npm run dev:web` first or let it start one
npm run build:web && npm run test:production   # built app, offline
npm run test:ai          # real AI models, one at a time; downloads about 170 MB on first run
npm run test:rust        # desktop backend
```

## Documentation

- [How it works](docs/HOW-IT-WORKS.md): start here for a plain overview, flow diagrams and the tools used
- [Status and roadmap](docs/STATUS.md): what works, what is untested, what is missing
- [Architecture](docs/ARCHITECTURE.md), including the project format and engine interfaces
- [Desktop app](docs/DESKTOP.md)
- [Privacy and security](docs/PRIVACY.md)
- [Licenses](docs/LICENSES.md)

## On a phone

Host the web app over HTTPS, open it in Chrome (Android) or Safari (iPhone), and choose "Add to Home Screen". It then opens like an app and works offline. A plain `http://192.168…` address does not work: browsers allow storage and video tools only on secure pages.

## Hosting the web app

Serve `apps/web/dist` over HTTPS with these headers. Without them the editor works, but local AI uses a single CPU thread.

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

License: GPL-3.0-or-later.

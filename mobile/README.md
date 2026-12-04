# PseudoIDE for Android and iPhone

The phone app for [PseudoIDE](https://pseudocodecompiler.vercel.app): write and run Cambridge O Level 2210 /
IGCSE 0478 pseudocode. Built with Expo (React Native). It uses the website's own compiler (`../js/engine.js`),
so results are identical.

## Run it on your phone

1. Install **Expo Go** on your phone (Play Store / App Store).
2. Install Node.js 22 or newer on your computer, then:
   ```bash
   cd mobile
   npm install
   npm start
   ```
3. Scan the QR code. Android: scan it in Expo Go. iPhone: scan it with the Camera app.

Edits to the code reload on the phone straight away.

## What's in it

- **Code**: editor with a key row for ←, brackets and Cambridge keywords; live error bar; Format; Run/Stop;
  Input box; answer `INPUT` while the program runs.
- **Examples** and a **Syntax guide** (tap Insert to add a snippet at the cursor).
- **Programs**: everything you write is saved on the phone.
- **Account**: sign in with your website account; theme, code size, strict mode.

## Next steps

- Publishing to the stores: [docs/STORE-RELEASE.md](docs/STORE-RELEASE.md)
- How the compiler runs inside the app: [docs/ENGINE-BRIDGE.md](docs/ENGINE-BRIDGE.md)
- Plans and known limitations: [docs/ROADMAP.md](docs/ROADMAP.md)
- Working on this with an AI agent: point it at [AGENTS.md](AGENTS.md)

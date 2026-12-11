# FLAPPY ARCADE

A retro arcade Flappy Bird-style browser game built with HTML5 Canvas, CSS, and vanilla JavaScript.

## Features

- **Retro Arcade Styling**: Pixel-inspired UI, cabinet frame, and animated parallax background.
- **Controls**:
  - **Flap**: `Space`, `ArrowUp`, `W`, or `Click / Tap` on the canvas
  - **Mute / Unmute SFX**: `M` key or the `SFX` button
- **Increasing Difficulty**: Pipe scroll speed increases and pipe gaps narrow as your score climbs.
- **Audio**: Synthesized 8-bit sound effects using the Web Audio API (no external audio assets required).
- **Medals & Milestones**:
  - **Bronze**: 10+
  - **Silver**: 25+
  - **Gold**: 50+
  - **Platinum**: 80+
- **Nickname & Global Cloud Leaderboard**: Uses Firebase Anonymous Authentication and Cloud Firestore to share the top 10 global scores in real time, while retaining local `localStorage` fallback for nickname, personal best, and mute preference.

## Architecture

- `public/index.html` — Game cabinet layout, HUD, overlays (nickname entry, start, game over), and the global **CLOUD / OFFLINE** leaderboard panel.
- `public/style.css` — Retro arcade styling and responsive layout.
- `public/game.js` — Game loop, physics, collision detection, `SoundEngine` (Web Audio API), `StorageService` (`localStorage` adapter), and `CloudService` (Firebase Anonymous Auth + Cloud Firestore).
- `firestore.rules` — Security rules enforcing authenticated reads, per-UID writes, strict field/type validation, monotonic score updates, server timestamp validation, and no deletions.

## Cloud & Local Storage Implementation

- **Firebase Anonymous Authentication**: Assigns each player a persistent `uid` without requiring a sign-in form.
- **Cloud Firestore (`leaderboard` collection)**:
  - Document ID: authenticated user's `uid`
  - Fields: `playerName`, `bestScore`, `updatedAt` (server timestamp)
  - Real-time updates via `onSnapshot` (`orderBy("bestScore", "desc")`, `limit(10)`)
  - Transactional writes via `runTransaction` so a lower score can never overwrite a higher personal best.
- **Offline Fallback**: If Firebase is unreachable, the status badge displays `OFFLINE` and local gameplay continues uninterrupted using `localStorage`.

## Live Website

Play online: **https://flappy-bird-cloud-283e5.web.app**

## Running Locally

Serve the `public/` directory with any static file server, for example:

```bash
npx serve public -l 8080
```

Then open `http://localhost:8080` in your browser.

## Deploying to Firebase Hosting

Manual deploy:

```bash
firebase deploy --only hosting --project flappy-bird-cloud-283e5
```

## CI/CD with GitHub Actions

The workflow in `.github/workflows/firebase-hosting.yml` runs automatically on every push to `main` (or manually via **Actions > Deploy to Firebase Hosting > Run workflow**):

1. Checks out the repository and sets up Node.js 22.
2. Validates that `public/index.html`, `public/style.css`, `public/game.js`, `firebase.json`, and `firestore.rules` exist, and runs `node --check public/game.js`.
3. Deploys `public/` to Firebase Hosting (`flappy-bird-cloud-283e5`, `live` channel) using `FirebaseExtended/action-hosting-deploy@v0` and the `FIREBASE_SERVICE_ACCOUNT_FLAPPY_BIRD_CLOUD_283E5` repository secret.

### Release History & Rollback

- **View Release History**: Open [Firebase Console Hosting](https://console.firebase.google.com/project/flappy-bird-cloud-283e5/hosting/sites) and select the `flappy-bird-cloud-283e5` site to see all deployed versions and timestamps.
- **Roll Back**: In Firebase Console Hosting, click the three-dot menu (`⋮`) next to any previous release and choose **Rollback**. Alternatively, check out the desired Git commit locally and run `firebase deploy --only hosting --project flappy-bird-cloud-283e5`.

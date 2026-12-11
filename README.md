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
- **Nickname & Local Leaderboard**: Saves your callsign, personal best, mute preference, and top 10 local scores in `localStorage`.

## Architecture

- `public/index.html` — Game cabinet layout, HUD, overlays (nickname entry, start, game over), and the **LOCAL** leaderboard panel.
- `public/style.css` — Retro arcade styling and responsive layout.
- `public/game.js` — Game loop, physics, collision detection, `SoundEngine` (Web Audio API), and `StorageService` (`localStorage` adapter).

## Local Storage Implementation

All persistence is currently handled locally in the browser via `StorageService` in `public/game.js`:
- `flappy_arcade_nickname`: Player callsign
- `flappy_arcade_best_score`: Personal best score
- `flappy_arcade_local_leaderboard`: Top 10 local scores
- `flappy_arcade_muted`: Sound effects mute state

`StorageService` is isolated so a cloud backend (such as Firebase) can be integrated later without rewriting the game loop.

## Running Locally

Serve the `public/` directory with any static file server, for example:

```bash
npx serve public -l 8080
```

Then open `http://localhost:8080` in your browser.

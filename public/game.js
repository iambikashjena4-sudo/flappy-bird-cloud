import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  query,
  orderBy,
  limit,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCusY_3NoZC82q6QD9pz5tl-BLmIfjRtig",
  authDomain: "flappy-bird-cloud-283e5.firebaseapp.com",
  projectId: "flappy-bird-cloud-283e5",
  storageBucket: "flappy-bird-cloud-283e5.firebasestorage.app",
  messagingSenderId: "237780455481",
  appId: "1:237780455481:web:9a099423d365d9a5957de8",
};

(() => {
  "use strict";

  const STORAGE_KEYS = {
    NICKNAME: "flappy_arcade_nickname",
    BEST_SCORE: "flappy_arcade_best_score",
    MUTED: "flappy_arcade_muted",
    THEME: "flappy_arcade_theme",
  };

  const MEDALS = [
    { name: "PLATINUM", className: "platinum", short: "PT", minScore: 80 },
    { name: "GOLD", className: "gold", short: "AU", minScore: 50 },
    { name: "SILVER", className: "silver", short: "AG", minScore: 25 },
    { name: "BRONZE", className: "bronze", short: "BR", minScore: 10 },
  ];

  /**
   * Local persistence layer.
   * Structured so a cloud/Firebase adapter can replace or wrap these methods later.
   */
  const StorageService = {
    getNickname() {
      return localStorage.getItem(STORAGE_KEYS.NICKNAME) || "";
    },
    setNickname(name) {
      localStorage.setItem(STORAGE_KEYS.NICKNAME, name);
    },
    getPersonalBest() {
      const raw = localStorage.getItem(STORAGE_KEYS.BEST_SCORE);
      const parsed = Number.parseInt(raw, 10);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    },
    setPersonalBest(score) {
      localStorage.setItem(STORAGE_KEYS.BEST_SCORE, String(score));
    },
    isMuted() {
      return localStorage.getItem(STORAGE_KEYS.MUTED) === "true";
    },
    setMuted(muted) {
      localStorage.setItem(STORAGE_KEYS.MUTED, String(Boolean(muted)));
    },
    getTheme() {
      return localStorage.getItem(STORAGE_KEYS.THEME) === "day" ? "day" : "night";
    },
    setTheme(theme) {
      localStorage.setItem(STORAGE_KEYS.THEME, theme);
    },
  };

  /**
   * Cloud persistence layer (Firebase Anonymous Auth + Cloud Firestore).
   */
  const CloudService = {
    app: null,
    auth: null,
    db: null,
    uid: null,
    online: false,
    unsubscribe: null,

    init(onStatusChange, onLeaderboardUpdate) {
      try {
        this.app = initializeApp(firebaseConfig);
        this.auth = getAuth(this.app);
        this.db = getFirestore(this.app);

        onAuthStateChanged(this.auth, (user) => {
          if (user) {
            this.uid = user.uid;
            this.subscribeLeaderboard(onStatusChange, onLeaderboardUpdate);
          } else {
            this.uid = null;
            this.online = false;
            onStatusChange(false);
          }
        });

        signInAnonymously(this.auth).catch(() => {
          this.online = false;
          onStatusChange(false);
        });
      } catch {
        this.online = false;
        onStatusChange(false);
      }
    },

    subscribeLeaderboard(onStatusChange, onLeaderboardUpdate) {
      if (this.unsubscribe) {
        this.unsubscribe();
      }
      const q = query(
        collection(this.db, "leaderboard"),
        orderBy("bestScore", "desc"),
        limit(10)
      );
      this.unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          this.online = true;
          onStatusChange(true);
          const entries = [];
          snapshot.forEach((docSnap) => {
            entries.push({ id: docSnap.id, ...docSnap.data() });
          });
          onLeaderboardUpdate(entries);
        },
        () => {
          this.online = false;
          onStatusChange(false);
        }
      );
    },

    async submitBestScore(playerName, score) {
      if (!this.db || !this.uid || score <= 0) return;
      const docRef = doc(this.db, "leaderboard", this.uid);
      try {
        await runTransaction(this.db, async (transaction) => {
          const snap = await transaction.get(docRef);
          if (snap.exists()) {
            const currentBest = snap.data().bestScore || 0;
            if (score <= currentBest) {
              return;
            }
          }
          transaction.set(docRef, {
            playerName: playerName.slice(0, 12),
            bestScore: score,
            updatedAt: serverTimestamp(),
          });
        });
      } catch {
        // Retain local gameplay if offline or transaction fails
      }
    },
  };

  /**
   * Retro 8-bit Web Audio synthesizer (no external audio files required).
   */
  class SoundEngine {
    constructor(muted) {
      this.muted = muted;
      this.ctx = null;
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    playTone(freq, duration, type = "square", volume = 0.08, slideTo = null) {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
      }

      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    }

    flap() {
      this.playTone(340, 0.09, "square", 0.06, 540);
    }

    score() {
      this.playTone(660, 0.07, "square", 0.07);
      setTimeout(() => this.playTone(880, 0.12, "square", 0.07), 65);
    }

    hit() {
      this.playTone(180, 0.22, "sawtooth", 0.1, 65);
    }

    newBest() {
      this.playTone(523, 0.08, "square", 0.07);
      setTimeout(() => this.playTone(659, 0.08, "square", 0.07), 80);
      setTimeout(() => this.playTone(784, 0.16, "square", 0.08), 160);
    }
  }

  // DOM Elements
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const hudScore = document.getElementById("hudScore");
  const hudSpeed = document.getElementById("hudSpeed");
  const themeBtn = document.getElementById("themeBtn");
  const muteBtn = document.getElementById("muteBtn");
  const changeNameBtn = document.getElementById("changeNameBtn");

  const nicknameOverlay = document.getElementById("nicknameOverlay");
  const nicknameForm = document.getElementById("nicknameForm");
  const nicknameInput = document.getElementById("nicknameInput");

  const startOverlay = document.getElementById("startOverlay");
  const startPlayerName = document.getElementById("startPlayerName");
  const startBestScore = document.getElementById("startBestScore");
  const startBtn = document.getElementById("startBtn");

  const gameOverOverlay = document.getElementById("gameOverOverlay");
  const medalBadge = document.getElementById("medalBadge");
  const medalLabel = document.getElementById("medalLabel");
  const finalScoreEl = document.getElementById("finalScore");
  const finalBestEl = document.getElementById("finalBest");
  const newBestTag = document.getElementById("newBestTag");
  const milestoneNote = document.getElementById("milestoneNote");
  const restartBtn = document.getElementById("restartBtn");

  const leaderboardList = document.getElementById("leaderboardList");
  const connectionStatus = document.getElementById("connectionStatus");

  // Game Constants
  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;
  const GROUND_HEIGHT = 84;
  const PLAYABLE_HEIGHT = HEIGHT - GROUND_HEIGHT;

  const GRAVITY = 1450; // px/s^2
  const FLAP_VELOCITY = -420; // px/s
  const BASE_PIPE_SPEED = 165; // px/s
  const MAX_PIPE_SPEED = 310;
  const BASE_PIPE_GAP = 148;
  const MIN_PIPE_GAP = 108;
  const PIPE_WIDTH = 62;
  const PIPE_SPAWN_DISTANCE = 225;

  const STATE = {
    NICKNAME: "NICKNAME",
    START: "START",
    PLAYING: "PLAYING",
    GAME_OVER: "GAME_OVER",
  };

  const sound = new SoundEngine(StorageService.isMuted());

  const game = {
    state: STATE.NICKNAME,
    nickname: StorageService.getNickname(),
    personalBest: StorageService.getPersonalBest(),
    score: 0,
    speedMultiplier: 1,
    groundOffset: 0,
    lastTime: 0,
    bird: {
      x: 104,
      y: PLAYABLE_HEIGHT / 2,
      vy: 0,
      radius: 15,
      rotation: 0,
      wingPhase: 0,
    },
    pipes: [],
    clouds: [
      { x: 40, y: 90, w: 68, speed: 18 },
      { x: 210, y: 150, w: 84, speed: 14 },
      { x: 340, y: 70, w: 56, speed: 22 },
    ],
    stars: Array.from({ length: 24 }, (_, i) => ({
      x: (i * 53 + 17) % 400,
      y: (i * 37 + 23) % 420,
      size: i % 3 === 0 ? 3 : 2,
    })),
    theme: StorageService.getTheme(),
    popups: [],
    particles: [],
  };

  function updateThemeUI() {
    themeBtn.textContent = game.theme === "day" ? "DAY" : "NIGHT";
  }

  function toggleTheme() {
    game.theme = game.theme === "day" ? "night" : "day";
    StorageService.setTheme(game.theme);
    updateThemeUI();
  }

  function updateMuteUI() {
    muteBtn.textContent = sound.muted ? "SFX: OFF" : "SFX: ON";
  }

  function toggleMute() {
    sound.muted = !sound.muted;
    StorageService.setMuted(sound.muted);
    updateMuteUI();
  }

  function setConnectionStatus(isCloud) {
    connectionStatus.textContent = isCloud ? "CLOUD" : "OFFLINE";
    connectionStatus.classList.toggle("cloud", isCloud);
    connectionStatus.classList.toggle("offline", !isCloud);
  }

  function renderLeaderboard(entries = []) {
    leaderboardList.innerHTML = "";

    if (entries.length === 0) {
      const empty = document.createElement("li");
      empty.className = "lb-empty";
      empty.textContent = CloudService.online
        ? "NO GLOBAL SCORES YET. FLY TO SET A RECORD!"
        : "CONNECTING TO CLOUD LEADERBOARD...";
      leaderboardList.appendChild(empty);
      return;
    }

    entries.forEach((entry, index) => {
      const li = document.createElement("li");
      li.className = "lb-item";
      if (index < 3) {
        li.classList.add(`rank-${index + 1}`);
      }
      if (CloudService.uid && entry.id === CloudService.uid) {
        li.classList.add("current-player");
      }

      const left = document.createElement("span");
      const rank = document.createElement("span");
      rank.className = "lb-rank";
      rank.textContent = `#${index + 1}`;
      left.appendChild(rank);
      left.appendChild(document.createTextNode(entry.playerName || "PLAYER"));

      const right = document.createElement("span");
      right.className = "lb-score";
      right.textContent = String(entry.bestScore ?? 0);

      li.appendChild(left);
      li.appendChild(right);
      leaderboardList.appendChild(li);
    });
  }

  function setOverlay(activeState) {
    game.state = activeState;
    nicknameOverlay.classList.toggle("hidden", activeState !== STATE.NICKNAME);
    startOverlay.classList.toggle("hidden", activeState !== STATE.START);
    gameOverOverlay.classList.toggle("hidden", activeState !== STATE.GAME_OVER);

    const playing = activeState === STATE.PLAYING;
    hudScore.classList.toggle("hidden", !playing);
    hudSpeed.classList.toggle("hidden", !playing);
  }

  function resetRound() {
    game.score = 0;
    game.speedMultiplier = 1;
    game.bird.y = PLAYABLE_HEIGHT / 2;
    game.bird.vy = 0;
    game.bird.rotation = 0;
    game.pipes = [];
    game.popups = [];
    game.particles = [];
    hudScore.textContent = "0";
    hudSpeed.textContent = "SPD 1.0x";
  }

  function showStartScreen() {
    resetRound();
    startPlayerName.textContent = game.nickname;
    startBestScore.textContent = String(game.personalBest);
    changeNameBtn.textContent = game.nickname || "PLAYER";
    setOverlay(STATE.START);
  }

  function startGame() {
    resetRound();
    setOverlay(STATE.PLAYING);
    flap();
  }

  function flap() {
    if (game.state !== STATE.PLAYING) return;
    game.bird.vy = FLAP_VELOCITY;
    game.bird.wingPhase = 1;
    sound.flap();
  }

  function getDifficultyParams() {
    const speed = Math.min(MAX_PIPE_SPEED, BASE_PIPE_SPEED + game.score * 3.2);
    const gap = Math.max(MIN_PIPE_GAP, BASE_PIPE_GAP - game.score * 0.75);
    return { speed, gap };
  }

  function spawnPipe() {
    const { gap } = getDifficultyParams();
    const minTop = 58;
    const maxTop = PLAYABLE_HEIGHT - gap - 58;
    const topHeight = minTop + Math.random() * (maxTop - minTop);

    game.pipes.push({
      x: WIDTH + 10,
      topHeight,
      gap,
      passed: false,
    });
  }

  function getMedalForScore(score) {
    for (const medal of MEDALS) {
      if (score >= medal.minScore) return medal;
    }
    return null;
  }

  function getNextMilestoneText(score) {
    const ascending = [...MEDALS].reverse();
    for (const medal of ascending) {
      if (score < medal.minScore) {
        return `NEXT MEDAL: ${medal.name} (${medal.minScore})`;
      }
    }
    return "ALL MEDALS UNLOCKED!";
  }

  function endGame() {
    sound.hit();
    const isNewBest = game.score > game.personalBest;
    if (isNewBest) {
      game.personalBest = game.score;
      StorageService.setPersonalBest(game.personalBest);
      CloudService.submitBestScore(game.nickname, game.personalBest);
      spawnCelebrationParticles();
      setTimeout(() => sound.newBest(), 180);
    }

    finalScoreEl.textContent = String(game.score);
    finalBestEl.textContent = String(game.personalBest);
    newBestTag.classList.toggle("hidden", !isNewBest);

    const medal = getMedalForScore(game.score);
    medalBadge.className = `medal-badge ${medal ? medal.className : "none"}`;
    medalBadge.textContent = medal ? medal.short : "--";
    medalLabel.textContent = medal ? medal.name : "NO MEDAL";
    milestoneNote.textContent = getNextMilestoneText(game.score);

    setOverlay(STATE.GAME_OVER);
  }

  function spawnCelebrationParticles() {
    const colors = ["#ffd166", "#06d6a0", "#4cc9f0", "#ef476f", "#ffffff"];
    for (let i = 0; i < 42; i++) {
      const angle = (Math.PI * 2 * i) / 42 + Math.random() * 0.2;
      const speed = 90 + Math.random() * 210;
      game.particles.push({
        x: WIDTH / 2,
        y: PLAYABLE_HEIGHT / 2 - 40,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 80,
        size: 4 + Math.random() * 4,
        color: colors[i % colors.length],
        life: 1.4,
      });
    }
  }

  function update(dt) {
    // Celebration particles (animate even on Game Over)
    for (let i = game.particles.length - 1; i >= 0; i--) {
      const pt = game.particles[i];
      pt.vy += 380 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) {
        game.particles.splice(i, 1);
      }
    }
    // Clouds drift gently in all states
    for (const cloud of game.clouds) {
      cloud.x -= cloud.speed * dt;
      if (cloud.x + cloud.w < 0) {
        cloud.x = WIDTH + 20;
      }
    }

    if (game.state === STATE.START) {
      game.bird.y = PLAYABLE_HEIGHT / 2 + Math.sin(performance.now() * 0.005) * 8;
      game.groundOffset = (game.groundOffset + BASE_PIPE_SPEED * 0.4 * dt) % 32;
      return;
    }

    if (game.state !== STATE.PLAYING) return;

    const { speed } = getDifficultyParams();
    game.speedMultiplier = speed / BASE_PIPE_SPEED;
    hudSpeed.textContent = `SPD ${game.speedMultiplier.toFixed(1)}x`;

    game.groundOffset = (game.groundOffset + speed * dt) % 32;

    // Bird physics
    game.bird.vy += GRAVITY * dt;
    game.bird.y += game.bird.vy * dt;
    game.bird.wingPhase = Math.max(0, game.bird.wingPhase - dt * 4);
    game.bird.rotation = Math.max(-0.45, Math.min(1.2, game.bird.vy / 500));

    // Ceiling & ground collision
    if (game.bird.y - game.bird.radius < 0) {
      game.bird.y = game.bird.radius;
      game.bird.vy = 0;
    }
    if (game.bird.y + game.bird.radius >= PLAYABLE_HEIGHT) {
      game.bird.y = PLAYABLE_HEIGHT - game.bird.radius;
      endGame();
      return;
    }

    // Spawn pipes
    const lastPipe = game.pipes[game.pipes.length - 1];
    if (!lastPipe || WIDTH - lastPipe.x >= PIPE_SPAWN_DISTANCE) {
      spawnPipe();
    }

    // Move pipes & check collisions
    for (let i = game.pipes.length - 1; i >= 0; i--) {
      const pipe = game.pipes[i];
      pipe.x -= speed * dt;

      if (!pipe.passed && pipe.x + PIPE_WIDTH < game.bird.x) {
        pipe.passed = true;
        game.score += 1;
        hudScore.textContent = String(game.score);
        sound.score();
        game.popups.push({
          x: game.bird.x,
          y: game.bird.y - 26,
          text: "+1",
          life: 0.65,
        });
      }

      // AABB vs Circle-ish hitbox (slightly forgiving for arcade feel)
      const hitRadius = game.bird.radius - 2;
      const withinX =
        game.bird.x + hitRadius > pipe.x && game.bird.x - hitRadius < pipe.x + PIPE_WIDTH;
      if (withinX) {
        const hitTop = game.bird.y - hitRadius < pipe.topHeight;
        const hitBottom = game.bird.y + hitRadius > pipe.topHeight + pipe.gap;
        if (hitTop || hitBottom) {
          endGame();
          return;
        }
      }

      if (pipe.x + PIPE_WIDTH < -10) {
        game.pipes.splice(i, 1);
      }
    }

    // Floating score popups
    for (let i = game.popups.length - 1; i >= 0; i--) {
      const p = game.popups[i];
      p.y -= 36 * dt;
      p.life -= dt;
      if (p.life <= 0) {
        game.popups.splice(i, 1);
      }
    }
  }

  function drawBackground() {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, PLAYABLE_HEIGHT);
    if (game.theme === "day") {
      skyGrad.addColorStop(0, "#4cc9f0");
      skyGrad.addColorStop(1, "#a8e6ff");
    } else {
      skyGrad.addColorStop(0, "#1d2b53");
      skyGrad.addColorStop(1, "#29366f");
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, WIDTH, PLAYABLE_HEIGHT);

    if (game.theme === "night") {
      ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
      for (const star of game.stars) {
        ctx.fillRect(star.x, star.y, star.size, star.size);
      }
    }

    // Retro pixel clouds
    ctx.fillStyle = game.theme === "day" ? "rgba(255, 255, 255, 0.72)" : "rgba(255, 255, 255, 0.12)";
    for (const cloud of game.clouds) {
      ctx.fillRect(Math.round(cloud.x), cloud.y, cloud.w, 18);
      ctx.fillRect(Math.round(cloud.x + 12), cloud.y - 10, cloud.w - 24, 10);
    }
  }

  function drawPipes() {
    for (const pipe of game.pipes) {
      const x = Math.round(pipe.x);
      const bottomY = pipe.topHeight + pipe.gap;
      const bottomH = PLAYABLE_HEIGHT - bottomY;

      // Top pipe body
      ctx.fillStyle = "#06d6a0";
      ctx.fillRect(x, 0, PIPE_WIDTH, pipe.topHeight);
      ctx.fillStyle = "#049a73";
      ctx.fillRect(x + PIPE_WIDTH - 12, 0, 12, pipe.topHeight);
      ctx.strokeStyle = "#091526";
      ctx.lineWidth = 3;
      ctx.strokeRect(x, -2, PIPE_WIDTH, pipe.topHeight + 2);

      // Top pipe lip
      ctx.fillStyle = "#06d6a0";
      ctx.fillRect(x - 4, pipe.topHeight - 22, PIPE_WIDTH + 8, 22);
      ctx.strokeRect(x - 4, pipe.topHeight - 22, PIPE_WIDTH + 8, 22);

      // Bottom pipe body
      ctx.fillStyle = "#06d6a0";
      ctx.fillRect(x, bottomY, PIPE_WIDTH, bottomH);
      ctx.fillStyle = "#049a73";
      ctx.fillRect(x + PIPE_WIDTH - 12, bottomY, 12, bottomH);
      ctx.strokeRect(x, bottomY, PIPE_WIDTH, bottomH + 2);

      // Bottom pipe lip
      ctx.fillStyle = "#06d6a0";
      ctx.fillRect(x - 4, bottomY, PIPE_WIDTH + 8, 22);
      ctx.strokeRect(x - 4, bottomY, PIPE_WIDTH + 8, 22);
    }
  }

  function drawGround() {
    ctx.fillStyle = "#5f574f";
    ctx.fillRect(0, PLAYABLE_HEIGHT, WIDTH, GROUND_HEIGHT);

    // Grass strip
    ctx.fillStyle = "#00e436";
    ctx.fillRect(0, PLAYABLE_HEIGHT, WIDTH, 14);

    // Scrolling pixel chevrons
    ctx.fillStyle = "#008751";
    for (let x = -32; x < WIDTH + 32; x += 32) {
      ctx.fillRect(Math.round(x - game.groundOffset), PLAYABLE_HEIGHT + 4, 16, 6);
    }

    ctx.strokeStyle = "#091526";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, PLAYABLE_HEIGHT);
    ctx.lineTo(WIDTH, PLAYABLE_HEIGHT);
    ctx.stroke();
  }

  function drawBird() {
    ctx.save();
    ctx.translate(game.bird.x, game.bird.y);
    ctx.rotate(game.bird.rotation);

    // Body
    ctx.fillStyle = "#ffd166";
    ctx.strokeStyle = "#091526";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, game.bird.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Wing
    const wingY = game.bird.wingPhase > 0.3 ? -5 : 2;
    ctx.fillStyle = "#fff1e8";
    ctx.fillRect(-10, wingY, 12, 8);
    ctx.strokeRect(-10, wingY, 12, 8);

    // Eye
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(3, -8, 8, 8);
    ctx.fillStyle = "#091526";
    ctx.fillRect(7, -6, 3, 4);

    // Beak
    ctx.fillStyle = "#ef476f";
    ctx.fillRect(10, -1, 10, 7);
    ctx.strokeRect(10, -1, 10, 7);

    ctx.restore();
  }

  function drawPopups() {
    ctx.font = "bold 16px 'Courier New', monospace";
    ctx.textAlign = "center";
    for (const p of game.popups) {
      ctx.fillStyle = `rgba(255, 209, 102, ${Math.min(1, p.life * 1.6)})`;
      ctx.fillText(p.text, p.x, p.y);
    }
  }

  function drawParticles() {
    for (const pt of game.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, pt.life));
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    drawBackground();
    drawPipes();
    drawGround();
    drawBird();
    drawPopups();
    drawParticles();
  }

  function loop(timestamp) {
    if (!game.lastTime) game.lastTime = timestamp;
    const dt = Math.min(0.05, (timestamp - game.lastTime) / 1000);
    game.lastTime = timestamp;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Event Listeners
  nicknameForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const cleaned = nicknameInput.value.trim().toUpperCase().slice(0, 12) || "PLAYER 1";
    game.nickname = cleaned;
    StorageService.setNickname(cleaned);
    showStartScreen();
  });

  changeNameBtn.addEventListener("click", () => {
    nicknameInput.value = game.nickname;
    setOverlay(STATE.NICKNAME);
    nicknameInput.focus();
  });

  startBtn.addEventListener("click", startGame);
  restartBtn.addEventListener("click", startGame);
  muteBtn.addEventListener("click", toggleMute);
  themeBtn.addEventListener("click", toggleTheme);

  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (game.state === STATE.PLAYING) {
      flap();
    } else if (game.state === STATE.START) {
      startGame();
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.code === "KeyM" && document.activeElement !== nicknameInput) {
      e.preventDefault();
      toggleMute();
      return;
    }

    if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
      if (document.activeElement === nicknameInput) return;
      e.preventDefault();
      if (game.state === STATE.PLAYING) {
        flap();
      } else if (game.state === STATE.START) {
        startGame();
      } else if (game.state === STATE.GAME_OVER) {
        startGame();
      }
    }
  });

  // Initialize
  updateMuteUI();
  updateThemeUI();
  renderLeaderboard();
  CloudService.init(setConnectionStatus, renderLeaderboard);
  if (game.nickname) {
    showStartScreen();
  } else {
    setOverlay(STATE.NICKNAME);
    nicknameInput.focus();
  }

  requestAnimationFrame(loop);
})();

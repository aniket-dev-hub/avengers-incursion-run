const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const speedEl = document.getElementById("speed");
const shieldEl = document.getElementById("shield");
const overlay = document.getElementById("overlay");
const titleEl = document.getElementById("title");
const subtitleEl = document.getElementById("subtitle");
const startBtn = document.getElementById("startBtn");
const audioStateEl = document.getElementById("audioState");

let audioCtx = null;
let muted = false;
let musicLoop = null;
let step = 0;

const bassLine = [
    110.0, 0, 110.0, 130.81, 146.83, 0, 130.81, 98.0,
    110.0, 0, 164.81, 146.83, 130.81, 0, 110.0, 98.0
];

function initAudio() {
    try {
        if (!audioCtx) {
            const AudioAPI = window.AudioContext || window.webkitAudioContext;
            if (AudioAPI) {
                audioCtx = new AudioAPI();
            }
        }
        if (audioCtx && audioCtx.state === "suspended") {
            audioCtx.resume();
        }
    } catch (e) { }
}

function tone(freq, dur, type, vol) {
    if (muted || !audioCtx || freq <= 0) return;
    try {
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + dur);
    } catch (e) { }
}

function startMusic() {
    initAudio();
    stopMusic();
    step = 0;
    musicLoop = setInterval(() => {
        if (!running || muted) return;
        const note = bassLine[step % bassLine.length];
        tone(note, 0.14, "sawtooth", 0.032);
        if (step % 4 === 0) {
            tone(note * 2, 0.1, "square", 0.02);
        }
        step++;
    }, 155);
}

function stopMusic() {
    if (musicLoop) {
        clearInterval(musicLoop);
        musicLoop = null;
    }
}

function coreSound() {
    tone(587.33, 0.08, "triangle", 0.06);
    setTimeout(() => tone(880.0, 0.12, "triangle", 0.06), 65);
}

function hitSound() {
    if (muted || !audioCtx) return;
    try {
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.exponentialRampToValueAtTime(38, now + 0.24);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.24);
    } catch (e) { }
}

function toggleMute() {
    muted = !muted;
    if (audioStateEl) {
        audioStateEl.textContent = muted ? "OFF" : "ON";
    }
}

let running = false;
let score = 0;
let bestScore = 0;
let shield = 100;
let speedMult = 1;
let tick = 0;
let invuln = 0;
let shake = 0;
let hazardTimer = 40;
let coreTimer = 90;
let roadOffset = 0;

const keys = {};
const ship = {
    x: 378,
    y: 445,
    w: 44,
    h: 48,
    vx: 0,
    speed: 6.4
};

let hazards = [];
let cores = [];
let particles = [];
let streaks = [];

for (let i = 0; i < 40; i++) {
    streaks.push({
        x: Math.random() * 800,
        y: Math.random() * 540,
        len: 10 + Math.random() * 22,
        spd: 3 + Math.random() * 5
    });
}

window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (e.code === "KeyM") {
        toggleMute();
    }
    if (!running && e.code === "Enter") {
        startGame();
    }
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code) && running) {
        e.preventDefault();
    }
});

window.addEventListener("keyup", (e) => {
    keys[e.code] = false;
});

function burst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 1.5 + Math.random() * 4;
        particles.push({
            x,
            y,
            vx: Math.cos(a) * s,
            vy: Math.sin(a) * s,
            life: 18 + Math.floor(Math.random() * 14),
            color
        });
    }
}

function spawnHazard() {
    const roll = Math.random();
    if (roll < 0.55) {
        const w = 120 + Math.random() * 130;
        const x = 30 + Math.random() * (740 - w);
        hazards.push({
            kind: "wall",
            x,
            y: -26,
            w,
            h: 22,
            vx: 0,
            vy: 3.8 * speedMult
        });
    } else {
        const size = 34;
        const x = 45 + Math.random() * 710;
        hazards.push({
            kind: "mine",
            x,
            y: -36,
            w: size,
            h: size,
            vx: (Math.random() - 0.5) * 2.4,
            vy: (3.3 + Math.random() * 1.1) * speedMult,
            rot: 0
        });
    }
}

function spawnCore() {
    cores.push({
        x: 60 + Math.random() * 680,
        y: -24,
        r: 13,
        vy: 3.4 * speedMult
    });
}

function syncHud() {
    if (scoreEl) scoreEl.textContent = Math.floor(score);
    if (speedEl) speedEl.textContent = `${speedMult.toFixed(1)}x`;
    if (shieldEl) shieldEl.textContent = `${Math.max(0, shield)}%`;
}

function startGame() {
    if (document.activeElement) {
        document.activeElement.blur();
    }
    score = 0;
    shield = 100;
    speedMult = 1;
    invuln = 0;
    shake = 0;
    hazardTimer = 30;
    coreTimer = 75;
    ship.x = 378;
    ship.y = 445;
    ship.vx = 0;
    hazards = [];
    cores = [];
    particles = [];

    syncHud();
    if (overlay) overlay.classList.add("hidden");
    running = true;
    startMusic();
}

function launchFromHeader() {
    const arena = document.getElementById("arena");
    if (arena) {
        arena.scrollIntoView({ behavior: "smooth" });
    }
    if (!running) {
        startGame();
    }
}

function endGame() {
    running = false;
    stopMusic();
    const finalScore = Math.floor(score);
    if (finalScore > bestScore) {
        bestScore = finalScore;
    }
    if (titleEl) titleEl.innerHTML = 'INCURSION <span>COLLAPSED</span>';
    if (subtitleEl) subtitleEl.textContent = `FINAL SCORE: ${finalScore} | BEST: ${bestScore} | MAX RIFT: ${speedMult.toFixed(1)}x`;
    if (startBtn) startBtn.textContent = "Relaunch Quinjet";
    if (overlay) overlay.classList.remove("hidden");
}

function hitsBox(a, b) {
    return (
        a.x < b.x + b.w &&
        a.x + a.w > b.x &&
        a.y < b.y + b.h &&
        a.y + a.h > b.y
    );
}

function update() {
    tick++;
    roadOffset = (roadOffset + 6 * speedMult) % 48;

    for (let i = 0; i < streaks.length; i++) {
        streaks[i].y += streaks[i].spd * speedMult;
        if (streaks[i].y > 540) {
            streaks[i].y = -streaks[i].len;
            streaks[i].x = Math.random() * 800;
        }
    }

    if (shake > 0) shake--;
    if (!running) return;
    if (invuln > 0) invuln--;

    score += 0.35 * speedMult;
    speedMult = Math.min(2.8, 1 + Math.floor(score / 250) * 0.1);

    ship.vx = 0;
    if ((keys["ArrowLeft"] || keys["KeyA"]) && ship.x > 18) {
        ship.x -= ship.speed;
        ship.vx = -1;
    }
    if ((keys["ArrowRight"] || keys["KeyD"]) && ship.x + ship.w < 782) {
        ship.x += ship.speed;
        ship.vx = 1;
    }
    if ((keys["ArrowUp"] || keys["KeyW"]) && ship.y > 260) {
        ship.y -= ship.speed * 0.8;
    }
    if ((keys["ArrowDown"] || keys["KeyS"]) && ship.y + ship.h < 522) {
        ship.y += ship.speed * 0.8;
    }

    hazardTimer--;
    if (hazardTimer <= 0) {
        spawnHazard();
        hazardTimer = Math.max(20, Math.floor(54 / speedMult));
    }

    coreTimer--;
    if (coreTimer <= 0) {
        spawnCore();
        coreTimer = 95 + Math.floor(Math.random() * 55);
    }

    const shipBox = {
        x: ship.x + 10,
        y: ship.y + 10,
        w: ship.w - 20,
        h: ship.h - 18
    };

    for (let i = hazards.length - 1; i >= 0; i--) {
        const h = hazards[i];
        h.x += h.vx;
        h.y += h.vy;
        if (h.kind === "mine") {
            h.rot += 0.08;
            if (h.x < 16 || h.x + h.w > 784) {
                h.vx *= -1;
            }
        }

        if (invuln === 0 && hitsBox(shipBox, h)) {
            shield -= 25;
            invuln = 45;
            shake = 10;
            hitSound();
            burst(ship.x + ship.w / 2, ship.y + ship.h / 2, "#4eae60", 16);
            hazards.splice(i, 1);
            syncHud();
            if (shield <= 0) {
                endGame();
                return;
            }
            continue;
        }

        if (h.y > 570) {
            hazards.splice(i, 1);
        }
    }

    for (let i = cores.length - 1; i >= 0; i--) {
        const c = cores[i];
        c.y += c.vy;
        const coreBox = { x: c.x - c.r, y: c.y - c.r, w: c.r * 2, h: c.r * 2 };

        if (hitsBox(shipBox, coreBox)) {
            score += 150;
            shield = Math.min(100, shield + 10);
            coreSound();
            burst(c.x, c.y, "#38bdf8", 12);
            cores.splice(i, 1);
            syncHud();
            continue;
        }

        if (c.y > 570) {
            cores.splice(i, 1);
        }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life--;
        if (p.life <= 0) {
            particles.splice(i, 1);
        }
    }

    if (tick % 6 === 0) {
        syncHud();
    }
}

function drawCorridor() {
    ctx.fillStyle = "#090b10";
    ctx.fillRect(0, 0, 800, 540);

    ctx.strokeStyle = "rgba(255, 179, 32, 0.14)";
    ctx.lineWidth = 2;
    for (let lane = 1; lane < 4; lane++) {
        const x = lane * 200;
        ctx.setLineDash([22, 26]);
        ctx.lineDashOffset = -roadOffset;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 540);
        ctx.stroke();
    }
    ctx.setLineDash([]);

    ctx.fillStyle = "rgba(78, 174, 96, 0.25)";
    ctx.fillRect(0, 0, 8, 540);
    ctx.fillRect(792, 0, 8, 540);

    ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
    for (let i = 0; i < streaks.length; i++) {
        ctx.fillRect(streaks[i].x, streaks[i].y, 2, streaks[i].len);
    }
}

function drawQuinjet() {
    if (invuln > 0 && Math.floor(invuln / 5) % 2 === 1) return;

    const cx = ship.x + ship.w / 2;
    const cy = ship.y + ship.h / 2;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ship.vx * 0.1);

    const flame = 10 + (tick % 4) * 3;
    ctx.fillStyle = "#ffb320";
    ctx.beginPath();
    ctx.moveTo(-10, 20);
    ctx.lineTo(-4, 20);
    ctx.lineTo(-7, 20 + flame);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(4, 20);
    ctx.lineTo(10, 20);
    ctx.lineTo(7, 20 + flame);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#cbd5e1";
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(22, 14);
    ctx.lineTo(12, 22);
    ctx.lineTo(-12, 22);
    ctx.lineTo(-22, 14);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(6, 4);
    ctx.lineTo(-6, 4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(-3, -8, 6, 8);

    ctx.restore();
}

function draw() {
    ctx.save();
    if (shake > 0) {
        ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    }

    drawCorridor();

    for (let i = 0; i < cores.length; i++) {
        const c = cores[i];
        ctx.save();
        ctx.shadowColor = "#38bdf8";
        ctx.shadowBlur = 14;
        ctx.fillStyle = "#38bdf8";
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(c.x, c.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    for (let i = 0; i < hazards.length; i++) {
        const h = hazards[i];
        ctx.save();
        if (h.kind === "wall") {
            ctx.shadowColor = "#4eae60";
            ctx.shadowBlur = 14;
            ctx.fillStyle = "#166534";
            ctx.fillRect(h.x, h.y, h.w, h.h);
            ctx.fillStyle = "#4eae60";
            ctx.fillRect(h.x, h.y + 6, h.w, h.h - 12);
            ctx.fillStyle = "#ffb320";
            ctx.fillRect(h.x, h.y, 8, h.h);
            ctx.fillRect(h.x + h.w - 8, h.y, 8, h.h);
        } else {
            ctx.translate(h.x + h.w / 2, h.y + h.h / 2);
            ctx.rotate(h.rot);
            ctx.shadowColor = "#ff205f";
            ctx.shadowBlur = 12;
            ctx.fillStyle = "#22c55e";
            ctx.fillRect(-14, -14, 28, 28);
            ctx.fillStyle = "#ff205f";
            ctx.fillRect(-6, -6, 12, 12);
        }
        ctx.restore();
    }

    drawQuinjet();

    for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, 3, 3);
    }

    ctx.restore();
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

loop();
(() => {
  const SAVE_KEY = 'broom_chase_v2_save';
  const BROOM_GOAL = 20;

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  const distVal = document.getElementById('distVal');
  const coinsVal = document.getElementById('coinsVal');
  const bestVal = document.getElementById('bestVal');
  const menuBest = document.getElementById('menuBest');
  const menuCoins = document.getElementById('menuCoins');
  const chargeText = document.getElementById('chargeText');
  const chargeFill = document.getElementById('chargeFill');
  const flyBtn = document.getElementById('flyBtn');
  const soundBtn = document.getElementById('soundBtn');
  const overlay = document.getElementById('overlay');
  const startBtn = document.getElementById('startBtn');

  const audio = window.BroomAudio;

  let save = { bestDist: 0, totalCoins: 0 };
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (raw) save = { bestDist: raw.bestDist || 0, totalCoins: raw.totalCoins || 0 };
  } catch (_) {}

  let w = 0, h = 0, dpr = 1;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  const stars = Array.from({ length: 48 }, () => ({
    x: Math.random(),
    y: Math.random() * 0.34,
    r: 0.7 + Math.random() * 1.6,
    tw: Math.random() * Math.PI * 2
  }));

  const pillars = Array.from({ length: 14 }, (_, i) => ({
    side: i % 2 === 0 ? -1 : 1,
    depth: i / 14,
    height: 110 + (i % 3) * 45,
    hue: i % 2 === 0 ? '#2b2442' : '#1f2842'
  }));

  let state = {
    running: false,
    time: 0,
    lane: 1,
    laneVisual: 1,
    rollAngle: 0,
    scroll: 0,
    speed: 1.05,
    distance: 0,
    coins: 0,
    combo: 0,
    comboTimer: 0,
    charge: 0,
    flyingTimer: 0,
    jumpY: 0,
    jumpVel: 0,
    slideTimer: 0,
    chaser: 0.25,
    shake: 0,
    flash: 0,
    spawnTimer: 0.5,
    entities: [],
    particles: [],
    floats: [],
    wasReady: false
  };

  function syncMenuStats() {
    menuBest.textContent = `${save.bestDist}m`;
    menuCoins.textContent = `${save.totalCoins}`;
    bestVal.textContent = `${save.bestDist}m`;
  }
  syncMenuStats();

  function resetState() {
    state = {
      running: true,
      time: 0,
      lane: 1,
      laneVisual: 1,
      rollAngle: 0,
      scroll: 0,
      speed: 1.05,
      distance: 0,
      coins: 0,
      combo: 0,
      comboTimer: 0,
      charge: 0,
      flyingTimer: 0,
      jumpY: 0,
      jumpVel: 0,
      slideTimer: 0,
      chaser: 0.22,
      shake: 0,
      flash: 0,
      spawnTimer: 0.45,
      entities: [],
      particles: [],
      floats: [],
      wasReady: false
    };
    updateHud();
  }

  function updateHud() {
    const d = Math.floor(state.distance);
    distVal.textContent = `${d}m`;
    coinsVal.textContent = `${state.coins}`;
    bestVal.textContent = `${Math.max(save.bestDist, d)}m`;

    const c = Math.min(BROOM_GOAL, state.charge);
    chargeText.textContent = `${c} / ${BROOM_GOAL}`;
    chargeFill.style.width = `${(c / BROOM_GOAL) * 100}%`;

    const isFlying = state.flyingTimer > 0;
    const isReady = !isFlying && state.charge >= BROOM_GOAL;

    if (isReady && !state.wasReady) audio.playBroomReady();
    state.wasReady = isReady;

    flyBtn.disabled = !isReady;
    flyBtn.classList.toggle('ready', isReady);
    flyBtn.classList.toggle('flying', isFlying);
    flyBtn.textContent = isFlying
      ? `طيران المكنسة • ${state.flyingTimer.toFixed(1)}s`
      : isReady
        ? 'امتطِ المكنسة وطر!'
        : `المكنسة (${c}/${BROOM_GOAL})`;
  }

  function spawnParticles(x, y, color, count, speedScale = 1) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (40 + Math.random() * 170) * speedScale;
      state.particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        life: 0.35 + Math.random() * 0.45,
        maxLife: 0.8,
        size: 2.5 + Math.random() * 4.5,
        color
      });
    }
  }

  function spawnFloat(x, y, text, color = '#ffd166') {
    state.floats.push({ x, y, text, color, life: 0.85 });
  }

  function activateBroom() {
    if (!state.running || state.flyingTimer > 0 || state.charge < BROOM_GOAL) return;
    audio.unlock();
    state.charge = 0;
    state.flyingTimer = 8.5;
    state.slideTimer = 0;
    state.jumpVel = 0;
    state.flash = 0.45;
    state.shake = 10;
    audio.playFlyLaunch();

    const p = project(state.laneVisual, 0);
    spawnParticles(p.x, p.y - 60, '#ffd166', 28, 1.4);
    spawnParticles(p.x, p.y - 60, '#64dfdf', 18, 1.1);
    spawnFloat(p.x, p.y - 110, 'انطلاق المكنسة!', '#64dfdf');
    updateHud();
  }

  flyBtn.addEventListener('click', activateBroom);

  soundBtn.addEventListener('click', () => {
    audio.unlock();
    const next = !audio.muted;
    audio.setMuted(next);
    soundBtn.classList.toggle('muted', next);
  });

  let touchX = 0, touchY = 0, touching = false;
  canvas.addEventListener('touchstart', (e) => {
    audio.unlock();
    const t = e.changedTouches[0];
    touchX = t.clientX;
    touchY = t.clientY;
    touching = true;
  }, { passive: true });

  canvas.addEventListener('touchend', (e) => {
    if (!touching || !state.running) return;
    touching = false;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchX;
    const dy = t.clientY - touchY;

    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 24) {
      const prev = state.lane;
      state.lane = dx > 0 ? Math.min(2, state.lane + 1) : Math.max(0, state.lane - 1);
      if (state.lane !== prev) {
        state.rollAngle = dx > 0 ? 0.28 : -0.28;
        audio.playSwitch();
      }
    } else if (dy < -24 && state.flyingTimer <= 0 && state.jumpY <= 4) {
      state.jumpVel = 15.8;
      state.slideTimer = 0;
      audio.playJump();
    } else if (dy > 24 && state.flyingTimer <= 0) {
      state.slideTimer = 0.72;
      state.jumpY = 0;
      state.jumpVel = 0;
      audio.playSlide();
    }
  }, { passive: true });

  window.addEventListener('keydown', (e) => {
    if (!state.running) return;
    if (e.key === 'ArrowLeft' || e.key === 'a') {
      state.lane = Math.max(0, state.lane - 1);
      audio.playSwitch();
    } else if (e.key === 'ArrowRight' || e.key === 'd') {
      state.lane = Math.min(2, state.lane + 1);
      audio.playSwitch();
    } else if (e.key === 'ArrowUp' || e.key === 'w') {
      if (state.flyingTimer <= 0 && state.jumpY <= 4) {
        state.jumpVel = 15.8;
        audio.playJump();
      }
    } else if (e.key === 'ArrowDown' || e.key === 's') {
      if (state.flyingTimer <= 0) {
        state.slideTimer = 0.72;
        audio.playSlide();
      }
    } else if (e.key === ' ') {
      activateBroom();
    }
  });

  startBtn.addEventListener('click', () => {
    audio.unlock();
    overlay.classList.add('hidden');
    resetState();
  });

  function horizonY() { return h * 0.27; }
  function bottomY() { return h * 0.97; }

  function project(laneFloat, depth) {
    const t = Math.max(0, Math.min(1.15, depth));
    const curve = Math.pow(t, 1.35);
    const scale = Math.max(0.14, 1 - curve * 0.82);
    const y = bottomY() - (bottomY() - horizonY()) * curve;
    const halfTop = w * 0.13;
    const halfBot = w * 0.46;
    const half = halfBot + (halfTop - halfBot) * curve;
    const x = w * 0.5 + (laneFloat - 1) * (half * 0.68);
    return { x, y, scale, half };
  }

  function spawnPattern() {
    const lane = Math.floor(Math.random() * 3);
    const alt = (lane + 1 + (Math.random() < 0.5 ? 0 : 1)) % 3;
    const r = Math.random();

    if (r < 0.36) {
      for (let i = 0; i < 4; i++) {
        state.entities.push({
          type: 'coin',
          lane,
          depth: 1.05 + i * 0.09,
          elev: state.flyingTimer > 0 ? 78 : Math.sin((i / 3) * Math.PI) * 26
        });
      }
    } else if (r < 0.64) {
      state.entities.push({ type: 'crystal', lane, depth: 1.08 });
      state.entities.push({ type: 'coin', lane: alt, depth: 1.08, elev: 14 });
      state.entities.push({ type: 'coin', lane: alt, depth: 1.16, elev: 14 });
    } else if (r < 0.85) {
      state.entities.push({ type: 'arch', lane, depth: 1.08 });
      state.entities.push({ type: 'coin', lane, depth: 1.16, elev: 6 });
    } else {
      const safe = Math.floor(Math.random() * 3);
      for (let l = 0; l < 3; l++) {
        if (l === safe) {
          state.entities.push({ type: 'coin', lane: l, depth: 1.08, elev: 18 });
        } else {
          state.entities.push({ type: 'crystal', lane: l, depth: 1.08 });
        }
      }
    }
  }

  function drawSkyAndCity() {
    const hy = horizonY();
    const sky = ctx.createLinearGradient(0, 0, 0, hy);
    sky.addColorStop(0, '#0a0f1f');
    sky.addColorStop(0.55, '#1d2240');
    sky.addColorStop(1, '#4c2c52');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, hy + 2);

    for (const s of stars) {
      const a = 0.35 + 0.65 * Math.abs(Math.sin(state.time * 1.8 + s.tw));
      ctx.fillStyle = `rgba(255,245,220,${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const moonX = w * 0.78;
    const moonY = hy * 0.42;
    const glow = ctx.createRadialGradient(moonX, moonY, 6, moonX, moonY, 68);
    glow.addColorStop(0, 'rgba(255, 224, 145, 0.95)');
    glow.addColorStop(0.4, 'rgba(244, 162, 97, 0.28)');
    glow.addColorStop(1, 'rgba(244, 162, 97, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 68, 0, Math.PI * 2);
    ctx.fill();

    for (const p of pillars) {
      const d = ((p.depth + state.scroll * 0.35) % 1);
      const depth = 1 - d;
      const proj = project(p.side > 0 ? 3.35 : -1.35, depth);
      const bw = 54 * proj.scale;
      const bh = p.height * proj.scale;
      ctx.fillStyle = p.hue;
      ctx.fillRect(proj.x - bw / 2, proj.y - bh, bw, bh + 18 * proj.scale);
      ctx.fillStyle = 'rgba(255, 209, 102, 0.16)';
      for (let row = 1; row <= 3; row++) {
        ctx.fillRect(proj.x - bw * 0.24, proj.y - bh * (row * 0.26), bw * 0.48, 3 * proj.scale);
      }
    }
  }

  function drawTrack() {
    const pTopL = project(-0.5, 1);
    const pTopR = project(3.5, 1);
    const pBotL = project(-0.5, 0);
    const pBotR = project(3.5, 0);

    ctx.fillStyle = '#111522';
    ctx.fillRect(0, horizonY(), w, h - horizonY());

    const roadGrad = ctx.createLinearGradient(0, horizonY(), 0, bottomY());
    roadGrad.addColorStop(0, '#1d2236');
    roadGrad.addColorStop(1, '#2d334d');
    ctx.fillStyle = roadGrad;
    ctx.beginPath();
    ctx.moveTo(pTopL.x, pTopL.y);
    ctx.lineTo(pTopR.x, pTopR.y);
    ctx.lineTo(pBotR.x, pBotR.y);
    ctx.lineTo(pBotL.x, pBotL.y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(100, 223, 223, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(pTopL.x, pTopL.y);
    ctx.lineTo(pBotL.x, pBotL.y);
    ctx.moveTo(pTopR.x, pTopR.y);
    ctx.lineTo(pBotR.x, pBotR.y);
    ctx.stroke();

    for (let l = 1; l <= 2; l++) {
      const a = project(l - 0.5, 1);
      const b = project(l - 0.5, 0);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    const step = 0.125;
    const phase = state.scroll % step;
    for (let i = 0; i < 9; i++) {
      const d = Math.max(0.02, 1 - (i * step + phase));
      const L = project(-0.5, d);
      const R = project(3.5, d);
      ctx.strokeStyle = `rgba(255, 209, 102, ${(0.06 + (1 - d) * 0.14).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(L.x, L.y);
      ctx.lineTo(R.x, R.y);
      ctx.stroke();
    }
  }

  function drawEntities() {
    const list = [...state.entities].sort((a, b) => b.depth - a.depth);
    for (const e of list) {
      const p = project(e.lane, e.depth);
      if (e.type === 'coin') {
        const spin = 0.45 + 0.55 * Math.abs(Math.cos(state.time * 6 + e.depth * 10));
        const r = 16 * p.scale;
        const y = p.y - (e.elev + 26) * p.scale;

        ctx.fillStyle = 'rgba(255, 209, 102, 0.24)';
        ctx.beginPath();
        ctx.arc(p.x, y, r * 1.45, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.ellipse(p.x, y, r * spin, r, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#fff3b0';
        ctx.lineWidth = 2 * p.scale;
        ctx.stroke();
      } else if (e.type === 'crystal') {
        const bw = 66 * p.scale;
        const bh = 54 * p.scale;
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, bw * 0.55, 9 * p.scale, 0, 0, Math.PI * 2);
        ctx.fill();

        const g = ctx.createLinearGradient(p.x, p.y - bh, p.x, p.y);
        g.addColorStop(0, '#ff758f');
        g.addColorStop(1, '#9b2226');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - bh);
        ctx.lineTo(p.x + bw * 0.5, p.y - bh * 0.35);
        ctx.lineTo(p.x + bw * 0.32, p.y);
        ctx.lineTo(p.x - bw * 0.32, p.y);
        ctx.lineTo(p.x - bw * 0.5, p.y - bh * 0.35);
        ctx.closePath();
        ctx.fill();
      } else if (e.type === 'arch') {
        const bw = 88 * p.scale;
        const yTop = p.y - 102 * p.scale;
        const hBar = 34 * p.scale;

        ctx.fillStyle = 'rgba(123, 44, 191, 0.28)';
        ctx.fillRect(p.x - bw / 2, yTop - 6 * p.scale, bw, hBar + 12 * p.scale);

        ctx.fillStyle = '#5a189a';
        ctx.fillRect(p.x - bw / 2, yTop, bw, hBar);
        ctx.strokeStyle = '#e0aaff';
        ctx.lineWidth = 2 * p.scale;
        ctx.strokeRect(p.x - bw / 2, yTop, bw, hBar);
      }
    }
  }

  function drawChaserAndWizard() {
    const cDepth = 0.09 + state.chaser * 0.07;
    const cp = project(state.laneVisual, cDepth);
    const pulse = 1 + Math.sin(state.time * 9) * 0.08;
    ctx.fillStyle = 'rgba(230, 57, 70, 0.26)';
    ctx.beginPath();
    ctx.arc(cp.x, cp.y - 48 * cp.scale, 46 * cp.scale * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2b0d17';
    ctx.beginPath();
    ctx.ellipse(cp.x, cp.y - 46 * cp.scale, 28 * cp.scale, 42 * cp.scale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ff4d6d';
    ctx.beginPath();
    ctx.arc(cp.x - 9 * cp.scale, cp.y - 54 * cp.scale, 4.5 * cp.scale, 0, Math.PI * 2);
    ctx.arc(cp.x + 9 * cp.scale, cp.y - 54 * cp.scale, 4.5 * cp.scale, 0, Math.PI * 2);
    ctx.fill();

    const wp = project(state.laneVisual, 0);
    const flying = state.flyingTimer > 0;
    const sliding = state.slideTimer > 0 && !flying;
    const bob = flying ? Math.sin(state.time * 14) * 9 : Math.abs(Math.sin(state.time * 12)) * 6;
    const elev = flying ? 105 + bob : state.jumpY + bob * 0.35;
    const yBase = wp.y - elev;

    const shadowScale = Math.max(0.35, 1 - elev / 180);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(wp.x, wp.y + 2, 34 * shadowScale, 10 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(wp.x, yBase);
    ctx.rotate(state.rollAngle);

    if (flying) {
      const aura = ctx.createRadialGradient(0, -24, 8, 0, -24, 72);
      aura.addColorStop(0, 'rgba(100, 223, 223, 0.45)');
      aura.addColorStop(1, 'rgba(100, 223, 223, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -24, 72, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = flying ? '#ffd166' : '#c68b59';
    ctx.lineWidth = flying ? 8 : 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (flying) {
      ctx.moveTo(-48, -6);
      ctx.lineTo(48, -6);
    } else {
      ctx.moveTo(-22, -18);
      ctx.lineTo(28, -74);
    }
    ctx.stroke();

    ctx.fillStyle = state.charge >= BROOM_GOAL || flying ? '#ffd166' : '#d4a373';
    ctx.beginPath();
    if (flying) {
      ctx.moveTo(42, -14);
      ctx.lineTo(64, -6);
      ctx.lineTo(42, 2);
    } else {
      ctx.moveTo(22, -82);
      ctx.lineTo(38, -88);
      ctx.lineTo(33, -66);
    }
    ctx.closePath();
    ctx.fill();

    const bodyH = sliding ? 34 : 62;
    const bodyW = sliding ? 48 : 38;
    const cloakGrad = ctx.createLinearGradient(0, -bodyH, 0, 0);
    cloakGrad.addColorStop(0, '#4ea8de');
    cloakGrad.addColorStop(1, '#254e70');
    ctx.fillStyle = cloakGrad;
    ctx.beginPath();
    ctx.roundRect(-bodyW / 2, -bodyH, bodyW, bodyH, 14);
    ctx.fill();

    ctx.fillStyle = '#1b1f2e';
    ctx.beginPath();
    ctx.moveTo(-24, -bodyH + 6);
    ctx.lineTo(24, -bodyH + 6);
    ctx.lineTo(0, -bodyH - 32);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawEffects() {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.life -= 0.016;
      if (pt.life <= 0) { state.particles.splice(i, 1); continue; }
      pt.x += pt.vx * 0.016;
      pt.y += pt.vy * 0.016;
      pt.vy += 260 * 0.016;
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (let i = state.floats.length - 1; i >= 0; i--) {
      const f = state.floats[i];
      f.life -= 0.016;
      if (f.life <= 0) { state.floats.splice(i, 1); continue; }
      f.y -= 48 * 0.016;
      ctx.globalAlpha = Math.min(1, f.life * 1.4);
      ctx.fillStyle = f.color;
      ctx.font = '800 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;

    if (state.flash > 0) {
      ctx.fillStyle = `rgba(255, 232, 163, ${state.flash.toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
      state.flash = Math.max(0, state.flash - 0.03);
    }
  }

  function saveRun() {
    const d = Math.floor(state.distance);
    save.bestDist = Math.max(save.bestDist, d);
    save.totalCoins += state.coins;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {}
    syncMenuStats();
  }

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    state.time += dt;

    ctx.save();
    if (state.shake > 0) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
      state.shake = Math.max(0, state.shake - dt * 28);
    }

    drawSkyAndCity();
    drawTrack();

    if (state.running) {
      const flying = state.flyingTimer > 0;
      const mult = flying ? 1.55 : 1;
      state.speed = Math.min(2.35, state.speed + dt * 0.022);
      const step = state.speed * mult * dt;

      state.scroll += step;
      state.distance += step * 32;
      state.laneVisual += (state.lane - state.laneVisual) * Math.min(1, dt * 16);
      state.rollAngle *= Math.pow(0.04, dt);

      audio.tickFootstep(dt, state.speed, flying);

      if (state.comboTimer > 0) {
        state.comboTimer -= dt;
        if (state.comboTimer <= 0) state.combo = 0;
      }

      if (flying) {
        state.flyingTimer = Math.max(0, state.flyingTimer - dt);
        state.chaser = Math.max(0.12, state.chaser - dt * 0.09);
        if (Math.random() < 0.5) {
          const p = project(state.laneVisual, 0);
          spawnParticles(p.x - 16, p.y - 98, '#64dfdf', 1, 0.45);
        }
      } else {
        state.jumpY += state.jumpVel * dt * 28;
        state.jumpVel -= 40 * dt;
        if (state.jumpY <= 0) { state.jumpY = 0; state.jumpVel = 0; }
        if (state.slideTimer > 0) state.slideTimer = Math.max(0, state.slideTimer - dt);
      }

      state.spawnTimer -= dt * mult;
      if (state.spawnTimer <= 0) {
        spawnPattern();
        state.spawnTimer = Math.max(0.38, 0.88 - state.speed * 0.2);
      }

      for (let i = state.entities.length - 1; i >= 0; i--) {
        const e = state.entities[i];
        e.depth -= step * 0.88;

        if (e.type === 'coin' && flying && e.depth < 0.52) {
          e.lane += (state.lane - e.lane) * Math.min(1, dt * 11);
        }

        if (e.depth <= 0.11 && e.depth >= -0.05 && Math.abs(e.lane - state.lane) < 0.35) {
          const p = project(state.laneVisual, 0);
          if (e.type === 'coin') {
            state.coins += 1;
            state.combo += 1;
            state.comboTimer = 1.6;
            if (!flying) state.charge = Math.min(BROOM_GOAL, state.charge + 1);
            audio.playCoin(state.combo);
            spawnParticles(p.x, p.y - 50, '#ffd166', 9, 0.7);
            spawnFloat(p.x, p.y - 78, '+1', '#ffd166');
            state.entities.splice(i, 1);
            continue;
          } else if (!flying) {
            const hitCrystal = e.type === 'crystal' && state.jumpY < 32;
            const hitArch = e.type === 'arch' && state.slideTimer <= 0;
            if (hitCrystal || hitArch) {
              state.chaser += 0.44;
              state.shake = 14;
              state.flash = 0.28;
              audio.playHit();
              spawnParticles(p.x, p.y - 45, '#ff4d6d', 18, 1.1);
              state.entities.splice(i, 1);
              if (state.chaser >= 1) {
                state.running = false;
                saveRun();
                audio.playGameOver();
                overlay.querySelector('h1').textContent = 'أمسك بك الحارس!';
                overlay.querySelector('p').textContent = `المسافة: ${Math.floor(state.distance)}m • العملات: ${state.coins}`;
                startBtn.textContent = 'إعادة المحاولة';
                overlay.classList.remove('hidden');
              }
              continue;
            }
          }
        }

        if (e.depth < -0.18) state.entities.splice(i, 1);
      }

      updateHud();
    }

    drawEntities();
    drawChaserAndWizard();
    drawEffects();
    ctx.restore();
  }

  requestAnimationFrame(frame);
})();

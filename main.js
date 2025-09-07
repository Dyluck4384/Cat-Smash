(() => {
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');
  const scoreEl = document.getElementById('score');
  const bestEl = document.getElementById('best');
  const timeEl = document.getElementById('time');
  const btn = document.getElementById('btn');
  const modeSel = document.getElementById('mode');
  const muteBtn = document.getElementById('mute');
  const resetBtn = document.getElementById('reset');
  const msg = document.getElementById('msg');

  function fit() {
    const margin = 12;
    const W = window.innerWidth - margin*2;
    const H = (window.innerHeight - 190);
    const targetW = 900, targetH = 540;
    const scale = Math.min(W/targetW, H/targetH);
    canvas.style.width = (targetW*scale)+'px';
    canvas.style.height = (targetH*scale)+'px';
  }
  window.addEventListener('resize', fit); fit();

  const KEY = 'whack-a-cat.v1';
  const store = {
    load() {
      try { return JSON.parse(localStorage.getItem(KEY)) || {best:0, recent:[]}; }
      catch { return {best:0, recent:[]}; }
    },
    save(d) { localStorage.setItem(KEY, JSON.stringify(d)); }
  };
  let data = store.load();
  bestEl.textContent = data.best;

  const sounds = {
    hit: new Audio('assets/hit.wav'),
    miss: new Audio('assets/miss.wav'),
    start: new Audio('assets/start.wav'),
    end: new Audio('assets/end.wav'),
  };
  let muted = false;
  function play(name) { if (!muted) { const a = sounds[name].cloneNode(); a.play().catch(()=>{}); } }
  muteBtn.addEventListener('click', () => {
    muted = !muted;
    muteBtn.textContent = muted ? '🔇' : '🔊';
  });

  resetBtn.addEventListener('click', () => {
    data = {best:0, recent:[]}; store.save(data);
    bestEl.textContent = data.best; msg.textContent = 'Scores reset.';
  });

  const cols = 5, rows = 3;
  const holes = [];
  for (let y=0; y<rows; y++) {
    for (let x=0; x<cols; x++) {
      holes.push({ x: (x+0.5)*(900/cols), y:(y+0.52)*(540/rows), r: 64 });
    }
  }

  let cats = [];
  let score = 0;
  let timeLeft = 60;
  let running = false;
  let lastSpawn = 0;

  function spawnCat(mode) {
    const h = holes[Math.floor(Math.random()*holes.length)];
    const maxR = h.r*0.72;
    const speedBase = mode==='nomercy' ? 380 : 520;
    const speed = Math.max(speedBase - score*8, mode==='nomercy' ? 200 : 320);
    cats.push({x:h.x, y:h.y, r:0, maxR, t:0, phase:'up', speed});
  }

  function drawHole(h) {
    ctx.save();
    const grd = ctx.createRadialGradient(h.x, h.y, 8, h.x, h.y+12, h.r);
    grd.addColorStop(0, '#262b35');
    grd.addColorStop(1, '#0f131b');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.ellipse(h.x, h.y+12, h.r, h.r*0.55, 0, 0, Math.PI*2);
    ctx.fill();
    ctx.globalAlpha = 0.12;
    ctx.strokeStyle = '#9aa7bd';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.ellipse(h.x, h.y+12, h.r*0.9, h.r*0.5, 0, 0, Math.PI*2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawCat(c) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.fillStyle = '#f2d58b';
    ctx.beginPath(); ctx.arc(0, 0, c.r, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#e8c978';
    ctx.beginPath(); ctx.moveTo(-c.r*0.8, -c.r*0.2);
    ctx.lineTo(-c.r*0.35, -c.r*1.1); ctx.lineTo(-c.r*0.1, -c.r*0.2); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo( c.r*0.8, -c.r*0.2);
    ctx.lineTo( c.r*0.35, -c.r*1.1); ctx.lineTo( c.r*0.1, -c.r*0.2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#17181c';
    ctx.beginPath(); ctx.arc(-c.r*0.35, -c.r*0.05, c.r*0.12, 0, Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc( c.r*0.35, -c.r*0.05, c.r*0.12, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#d86d6d';
    ctx.beginPath(); ctx.arc(0, c.r*0.08, c.r*0.12, 0, Math.PI*2); ctx.fill();
    ctx.strokeStyle = '#fafafa'; ctx.lineWidth = Math.max(1, c.r*0.06); ctx.globalAlpha = 0.55;
    for (let i=-1;i<=1;i+=2) {
      ctx.beginPath(); ctx.moveTo(i*c.r*0.2, c.r*0.08); ctx.lineTo(i*c.r*0.9, c.r*0.0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i*c.r*0.2, c.r*0.16); ctx.lineTo(i*c.r*0.9, c.r*0.22); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  class Particle {
    constructor(x,y) {
      this.x=x; this.y=y; this.vx=(Math.random()-0.5)*7; this.vy=(Math.random()-1.2)*7;
      this.r=7; this.a=1;
    }
    step() { this.x+=this.vx; this.y+=this.vy; this.vy+=0.22; this.r*=0.96; this.a*=0.95; }
    draw() { ctx.globalAlpha=this.a; ctx.fillStyle='#9ef01a'; ctx.beginPath(); ctx.arc(this.x,this.y,this.r,0,Math.PI*2); ctx.fill(); ctx.globalAlpha=1; }
  }
  const particles=[];

  function tick(ts) {
    ctx.clearRect(0,0,900,540);
    holes.forEach(drawHole);

    if (running) {
      const mode = modeSel.value;
      const spawnEvery = mode==='nomercy' ? 300 : 450;
      if (ts - lastSpawn > spawnEvery) { lastSpawn = ts; spawnCat(mode); }

      for (let i=cats.length-1; i>=0; i--) {
        const cat = cats[i];
        cat.t += 16;
        const s = 16 / cat.speed;
        if (cat.phase === 'up') {
          cat.r += cat.maxR * s;
          if (cat.r >= cat.maxR) { cat.phase = 'hold'; cat.t = 0; }
        } else if (cat.phase === 'hold') {
          const holdTime = (mode==='nomercy' ? 260 : 450);
          if (cat.t > holdTime) { cat.phase = 'down'; }
        } else if (cat.phase === 'down') {
          cat.r -= cat.maxR * s;
          if (cat.r <= 0) { cats.splice(i,1); if (mode==='nomercy') { score=Math.max(0, score-1); scoreEl.textContent = score; play('miss'); } }
        }
      }
      cats.forEach(drawCat);
    } else {
      ctx.save();
      ctx.fillStyle = '#9aa7bd';
      ctx.textAlign = 'center';
      ctx.font = '20px system-ui, -apple-system, Segoe UI';
      ctx.fillText('Tap Start. Whack cats (gently). 60s. Offline. No ads.', 450, 270);
      ctx.restore();
    }

    particles.forEach(p=>{ p.step(); p.draw(); });
    for (let i=particles.length-1;i>=0;i--) if (particles[i].a<0.05) particles.splice(i,1);

    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  function ptFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (900 / rect.width);
    const y = (e.clientY - rect.top) * (540 / rect.height);
    return {x,y};
  }

  function handleTap(e) {
    if (!running) return;
    const p = ptFromEvent(e.changedTouches ? e.changedTouches[0] : e);
    for (let i=cats.length-1; i>=0; i--) {
      const c = cats[i];
      const dx = p.x - c.x, dy = p.y - c.y;
      if (Math.hypot(dx, dy) <= c.r) {
        score++;
        scoreEl.textContent = score;
        play('hit');
        for (let j=0;j<9;j++) particles.push(new Particle(c.x, c.y));
        cats.splice(i,1);
        return;
      }
    }
    play('miss');
  }
  canvas.addEventListener('pointerdown', handleTap, {passive:true});
  canvas.addEventListener('touchstart', handleTap, {passive:true});

  function startGame() {
    score = 0; timeLeft = 60;
    scoreEl.textContent = score; timeEl.textContent = timeLeft;
    running = true; cats = []; lastSpawn = 0; msg.textContent='';
    btn.disabled = true; btn.textContent = 'Playing…';
    play('start');
    const timer = setInterval(() => {
      if (!running) { clearInterval(timer); return; }
      timeLeft--; timeEl.textContent = timeLeft;
      if (timeLeft <= 0) {
        running = false;
        btn.disabled = false; btn.textContent = 'Start';
        play('end');
        data.best = Math.max(data.best, score);
        data.recent.unshift({ts: Date.now(), score, mode: modeSel.value});
        data.recent = data.recent.slice(0, 10);
        store.save(data);
        bestEl.textContent = data.best;
        msg.textContent = `Final: ${score} (${modeSel.value})  — Recent: ${data.recent.map(r=>r.score).join(', ')}`;
        clearInterval(timer);
      }
    }, 1000);
  }
  btn.addEventListener('click', startGame);
})();
"use strict";
// Hareket katmanları: gökyüzünde bulut/kuş/yıldız, yolda arabalar, odada ışık tozu.
window.Fx = (() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const rand = (a, b) => a + Math.random() * (b - a);

  // Görünür olan her katmanı tek döngüde çizer.
  const layers = [];
  let last = 0;
  requestAnimationFrame(function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    layers.forEach((l) => { if (l.el.offsetParent !== null && l.visible) l.draw(dt, now / 1000); });
    requestAnimationFrame(tick);
  });

  function register(el, draw) {
    const layer = { el, draw, visible: true };
    new IntersectionObserver((es) => { layer.visible = es[0].isIntersecting; }).observe(el);
    layers.push(layer);
    if (still) requestAnimationFrame(() => draw(0, 0));
  }

  function fit(canvas) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    return [w, h];
  }

  function puff(color) {
    const c = document.createElement("canvas");
    c.width = 420; c.height = 150;
    const x = c.getContext("2d");
    for (let i = 0; i < 26; i++) {
      const cx = rand(70, 350), cy = rand(55, 100), r = rand(22, 55) * (1 - Math.abs(cx - 210) / 420);
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, `rgba(${color},.55)`);
      g.addColorStop(1, `rgba(${color},0)`);
      x.fillStyle = g;
      x.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    return c;
  }

  function sky(canvas) {
    const ctx = canvas.getContext("2d");
    const day = [puff("255,255,255"), puff("244,240,234"), puff("250,248,244")];
    const dusk = [puff("120,135,190"), puff("95,110,165"), puff("140,150,200")];
    const clouds = Array.from({ length: 11 }, (_, i) => ({ x: Math.random(), y: rand(0, 0.55), s: rand(0.45, 1.25), v: rand(0.006, 0.022), k: i % 3 }));
    const birds = Array.from({ length: 9 }, (_, i) => ({ x: rand(-0.2, 1), y: 0.08 + (i % 3) * 0.09 + rand(0, 0.06), v: rand(0.035, 0.07), p: rand(0, 6), s: rand(5, 11) }));
    const stars = Array.from({ length: 140 }, () => ({ x: Math.random(), y: rand(0, 0.7), r: rand(0.4, 1.5), p: rand(0, 6) }));
    register(canvas, (dt, t) => {
      const [w, h] = fit(canvas);
      const night = canvas.closest(".night") !== null;
      ctx.clearRect(0, 0, w, h);
      if (night) {
        stars.forEach((s) => {
          ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.3 + s.p));
          ctx.fillStyle = "#fff";
          ctx.fillRect(s.x * w, s.y * h, s.r, s.r);
        });
      }
      const scale = Math.max(0.5, w / 1300);
      clouds.forEach((c) => {
        c.x = c.x > 1.25 ? -0.35 : c.x + c.v * dt;
        const img = (night ? dusk : day)[c.k];
        ctx.globalAlpha = night ? 0.55 : 0.85;
        ctx.drawImage(img, c.x * w, c.y * h, img.width * c.s * scale, img.height * c.s * scale);
      });
      ctx.globalAlpha = night ? 0.25 : 0.8;
      ctx.strokeStyle = "#3d2a2a";
      ctx.lineWidth = 1.6;
      birds.forEach((b) => {
        b.x = b.x > 1.1 ? -0.15 : b.x + b.v * dt;
        const x = b.x * w, y = b.y * h + Math.sin(t * 0.9 + b.p) * 8, flap = Math.sin(t * 7 + b.p) * b.s * 0.55, s = b.s * scale + 2;
        ctx.beginPath();
        ctx.moveTo(x - s, y - flap);
        ctx.quadraticCurveTo(x - s * 0.4, y - s * 0.35, x, y);
        ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.35, x + s, y - flap);
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
    });
  }

  function dust(canvas) {
    const ctx = canvas.getContext("2d");
    const motes = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: rand(0.8, 2.8), v: rand(0.006, 0.025), p: rand(0, 6) }));
    if (still) return;
    register(canvas, (dt, t) => {
      const [w, h] = fit(canvas);
      ctx.clearRect(0, 0, w, h);
      motes.forEach((m) => {
        m.y = m.y < -0.02 ? 1.02 : m.y - m.v * dt;
        ctx.globalAlpha = 0.15 + 0.35 * Math.abs(Math.sin(t + m.p));
        ctx.fillStyle = "#ffe6bd";
        ctx.beginPath();
        ctx.arc((m.x + Math.sin(t * 0.4 + m.p) * 0.012) * w, m.y * h, m.r, 0, 7);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    });
  }

  // cars: her araba için kırpılmış görselin konumu (%) ve yol eğrisi [dx%, dy%, ölçek]
  function cars(layer, data) {
    const list = Object.values(data).map((car, i) => {
      const box = document.createElement("div");
      box.className = "car";
      const [bx, by, bw, bh] = car.box;
      box.style.cssText = `left:${bx}%;top:${by}%;width:${bw}%;height:${bh}%;transform-origin:${((car.anchor[0] - bx) / bw) * 100}% ${((car.anchor[1] - by) / bh) * 100}%`;
      ["day", "night"].forEach((time) => {
        const img = document.createElement("img");
        img.src = car.img[time];
        img.alt = "";
        img.className = time;
        box.appendChild(img);
      });
      layer.appendChild(box);
      return { car, box, x: i ? 18 : -6, speed: 6.5 + i * 2 };
    });
    register(layer, (dt) => {
      const w = layer.clientWidth, h = layer.clientHeight;
      list.forEach((item) => {
        const { car, box } = item;
        item.x += car.heading * item.speed * dt;
        if (item.x > 36) item.x = -22;           // görselden çıkınca karşı uçtan girer
        if (item.x < -22) item.x = 36;
        const at = (item.x + 70) / 10;
        const i = Math.max(0, Math.min(car.path.length - 2, Math.floor(at)));
        const k = at - i;
        const [dx, dy, s] = car.path[i].map((v, n) => v + (car.path[i + 1][n] - v) * k);
        box.style.transform = `translate(${(dx * w) / 100}px,${(dy * h) / 100}px) scale(${s})`;
      });
    });
  }

  return { sky, dust, cars };
})();

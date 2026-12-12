"use strict";
// 360° oda görüntüleyici: eşdikdörtgen görseli WebGL ile perspektife çevirir.
window.Pano = (canvas, layer) => {
  const gl = canvas.getContext("webgl", { preserveDrawingBuffer: true });
  if (!gl) return null;
  const RAD = Math.PI / 180;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const state = { yaw: 0, pitch: 0, fov: 92, spots: [], ready: false, idle: !reduce, token: 0 };

  const shader = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, "attribute vec2 p;varying vec2 v;void main(){v=p;gl_Position=vec4(p,0.,1.);}"));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `
    precision highp float;varying vec2 v;uniform sampler2D tex;uniform vec3 f,r,u;uniform vec2 t;
    void main(){
      vec3 d=normalize(f+r*v.x*t.x+u*v.y*t.y);
      float yaw=atan(d.x,d.z), pitch=asin(clamp(d.y,-1.,1.));
      gl_FragColor=texture2D(tex,vec2(fract(.5+yaw/6.2831853),.5-pitch/3.1415927));
    }`));
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const uni = Object.fromEntries(["f", "r", "u", "t"].map((n) => [n, gl.getUniformLocation(program, n)]));
  const texture = gl.createTexture();

  function basis() {
    const y = state.yaw * RAD, p = state.pitch * RAD;
    const f = [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)];
    const r = [Math.cos(y), 0, -Math.sin(y)];
    const u = [-Math.sin(y) * Math.sin(p), Math.cos(p), -Math.cos(y) * Math.sin(p)];
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    // fov yatay açıdır; dar ekranda dikey açı aşırı büyümesin
    const tx = Math.min(Math.tan((state.fov * RAD) / 2), Math.tan(38 * RAD) * aspect);
    return { f, r, u, tx, ty: tx / aspect };
  }

  function draw() {
    if (!state.ready || !canvas.clientWidth) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    const b = basis();
    gl.uniform3fv(uni.f, b.f);
    gl.uniform3fv(uni.r, b.r);
    gl.uniform3fv(uni.u, b.u);
    gl.uniform2f(uni.t, b.tx, b.ty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    placeSpots(b);
  }

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function placeSpots(b) {
    state.spots.forEach(({ el, yaw, pitch }) => {
      const d = [Math.sin(yaw * RAD) * Math.cos(pitch * RAD), Math.sin(pitch * RAD), Math.cos(yaw * RAD) * Math.cos(pitch * RAD)];
      const z = dot(d, b.f);
      const x = dot(d, b.r) / z / b.tx, y = dot(d, b.u) / z / b.ty;
      const visible = z > 0.1 && Math.abs(x) < 0.95 && Math.abs(y) < 0.92;
      el.hidden = !visible;
      if (visible) {
        el.style.left = `${(x + 1) * 50}%`;
        el.style.top = `${(1 - y) * 50}%`;
      }
    });
  }

  function loadData(name) {
    if (window.PANOS && window.PANOS[name]) return Promise.resolve(window.PANOS[name]);
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = `assets/pano_${name}.js`;
      s.onload = () => resolve(window.PANOS[name]);
      s.onerror = () => { s.remove(); reject(new Error("panorama yüklenemedi")); };
      document.head.appendChild(s);
    });
  }

  async function open(name, yaw, spots) {
    const token = ++state.token;
    canvas.classList.add("loading");
    const img = new Image();
    img.src = await loadData(name);
    await img.decode();
    if (token !== state.token) return;
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    let source = img;
    if (img.width > max) {
      source = document.createElement("canvas");
      source.width = max; source.height = max / 2;
      source.getContext("2d").drawImage(img, 0, 0, source.width, source.height);
    }
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    state.yaw = yaw; state.pitch = -4; state.ready = true;
    layer.replaceChildren();
    state.spots = spots.map((s) => {
      const el = document.createElement("button");
      el.className = "spot";
      el.textContent = s.label;
      el.addEventListener("click", s.go);
      layer.appendChild(el);
      return { el, yaw: s.yaw, pitch: s.pitch };
    });
    canvas.dataset.pano = name;
    canvas.classList.remove("loading");
    state.idle = !reduce;
    state.fov = BASE_FOV;
    draw();
    if (!reduce) tween(900, (k) => { state.fov = BASE_FOV + 14 * (1 - k); });
  }

  // kısa canlandırma: k 0→1 (yumuşak)
  function tween(ms, step) {
    return new Promise((resolve) => {
      const start = performance.now();
      requestAnimationFrame(function frame(now) {
        const t = Math.max(0, Math.min(1, (now - start) / ms));
        step(t * t * (3 - 2 * t));
        draw();
        if (t < 1) requestAnimationFrame(frame); else resolve();
      });
    });
  }
  const BASE_FOV = state.fov;

  // kapıya dönüp içeri doğru ilerleme hissi
  function walk(yaw) {
    state.idle = false;
    if (reduce) return Promise.resolve();
    const y0 = state.yaw, p0 = state.pitch, f0 = state.fov;
    const delta = ((yaw - y0 + 540) % 360) - 180;
    return tween(650, (k) => {
      state.yaw = y0 + delta * k;
      state.pitch = p0 * (1 - k);
      state.fov = f0 + (46 - f0) * k;
    });
  }

  let resume = 0;
  function rest() {
    clearTimeout(resume);
    if (!reduce) resume = setTimeout(() => { state.idle = true; }, 5000);
  }

  function turn(dyaw, dpitch) {
    rest();
    state.idle = false;
    state.yaw = (state.yaw + dyaw + 540) % 360 - 180;
    state.pitch = Math.max(-75, Math.min(75, state.pitch + dpitch));
    draw();
  }
  function zoom(delta) {
    rest();
    state.idle = false;
    state.fov = Math.max(45, Math.min(108, state.fov + delta));
    draw();
  }

  const pointers = new Map();
  let pinch = 0;
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    state.idle = false;
  });
  canvas.addEventListener("pointermove", (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) zoom((pinch - d) * 0.2);
      pinch = d;
      return;
    }
    const k = state.fov / canvas.clientWidth;
    turn(-(e.clientX - last[0]) * k, (e.clientY - last[1]) * k);
  });
  ["pointerup", "pointercancel"].forEach((ev) => canvas.addEventListener(ev, (e) => { pointers.delete(e.pointerId); pinch = 0; }));
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoom(e.deltaY * 0.05); }, { passive: false });
  canvas.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, 6], ArrowDown: [0, -6] }[e.key];
    if (step) { e.preventDefault(); turn(...step); }
    if (e.key === "+" || e.key === "-") zoom(e.key === "+" ? -6 : 6);
  });
  window.addEventListener("resize", draw);

  let before = 0;
  requestAnimationFrame(function spin(now) {
    if (state.idle && state.ready && canvas.clientWidth) {
      state.yaw += Math.min(50, now - before) * 0.006;
      draw();
    }
    before = now;
    requestAnimationFrame(spin);
  });

  return { open, walk, draw, turn, state };
};

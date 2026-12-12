"use strict";
// Sitenin giriş bölümü: aşağı kaydırdıkça bina üzerinde kat kat inilir.
window.Tower = (() => {
  const NS = "http://www.w3.org/2000/svg";
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ASPECT = 2560 / 2400;  // kule görselinin en/boy oranı
  const BLOCK_X = 0.43;        // görselde bloğun yatay merkezi

  return ({ towers, renderUnits, freeCount }) => {
    const root = document.querySelector("#tower");
    const stage = root.querySelector(".tstage");
    const inner = root.querySelector(".tcanvas");
    const svg = root.querySelector("svg");
    const rail = root.querySelector(".rail");
    const intro = root.querySelector(".intro");
    const title = root.querySelector("#t-title");
    const free = root.querySelector("#t-free");
    const list = root.querySelector("#t-units");
    const FLOORS = Object.values(towers)[0].length;
    let block = Object.keys(towers)[0];
    let floor = 0;
    let shown = null;

    const centerY = (i) => towers[block][i].reduce((s, p) => s + p[1], 0) / 4;
    const range = () => root.offsetHeight - window.innerHeight;
    const progress = () => Math.max(0, Math.min(1, -root.getBoundingClientRect().top / Math.max(1, range())));

    function go(toBlock, toFloor) {
      if (toBlock !== block) setBlock(toBlock);
      const top = window.scrollY + root.getBoundingClientRect().top + ((FLOORS - toFloor) / (FLOORS - 1)) * range();
      window.scrollTo({ top, behavior: still ? "auto" : "smooth" });
    }

    function select(next) {
      floor = next;
      title.textContent = `${block} Blok · ${floor}. kat`;
      free.textContent = `${freeCount(block, floor)} daire satışta`;
      renderUnits(list, block, floor);
      svg.querySelectorAll("polygon").forEach((p, i) => p.classList.toggle("hot", i === floor - 1));
      rail.querySelectorAll("button").forEach((b) => b.classList.toggle("on", Number(b.dataset.floor) === floor));
    }

    function setBlock(next) {
      block = next;
      root.querySelectorAll(".tblocks button").forEach((b) => b.classList.toggle("on", b.dataset.block === block));
      root.querySelector("img.day").src = `assets/tower_${block}_day.webp`;
      root.querySelector("img.night").src = `assets/tower_${block}_night.webp`;
      svg.replaceChildren(...towers[block].map((pts, i) => {
        const p = document.createElementNS(NS, "polygon");
        p.setAttribute("points", pts.map((q) => q.join(",")).join(" "));
        p.addEventListener("click", () => go(block, i + 1));
        return p;
      }));
      if (floor) select(floor);
    }

    Object.keys(towers).forEach((name) => {
      const b = document.createElement("button");
      b.textContent = `${name} Blok`;
      b.dataset.block = name;
      b.addEventListener("click", () => setBlock(name));
      root.querySelector(".tblocks").appendChild(b);
    });
    for (let f = FLOORS; f >= 1; f--) {
      const b = document.createElement("button");
      b.textContent = f;
      b.dataset.floor = f;
      b.setAttribute("aria-label", `${f}. kat`);
      b.addEventListener("click", () => go(block, f));
      rail.appendChild(b);
    }
    setBlock(block);

    requestAnimationFrame(function follow() {
      if (root.offsetParent !== null) {
        const w = stage.clientWidth, h = stage.clientHeight;
        const narrow = w < 800;
        const width = Math.max(w, h * (narrow ? 0.9 : ASPECT));
        const height = width / ASPECT;
        const done = progress();
        const at = (FLOORS - 1) * (1 - done);
        const i = Math.floor(at), k = at - i;
        const cy = centerY(i) + (centerY(Math.min(FLOORS - 1, i + 1)) - centerY(i)) * k;
        // en üstte çatı ve gök görünsün; inerken seçili kat ortaya gelsin
        const focus = narrow ? 0.42 : 0.55;
        const lead = Math.max(0, 1 - done * 6) * h * (narrow ? 0.12 : 0.16);
        const target = Math.max(h - height, Math.min(lead, h * focus - (cy / 100) * height + lead));
        shown = shown === null || still ? target : shown + (target - shown) * 0.14;
        const left = Math.max(w - width, Math.min(0, w * (narrow ? 0.54 : BLOCK_X) - width * BLOCK_X));
        inner.style.width = `${width}px`;
        inner.style.height = `${height}px`;
        inner.style.transform = `translate(${left}px,${shown}px)`;
        stage.style.backgroundPositionY = `${done * 100}%`;
        intro.style.opacity = String(Math.max(0, 1 - done * 8));
        const next = Math.round(at) + 1;
        if (next !== floor) select(next);
      }
      requestAnimationFrame(follow);
    });

    return { go };
  };
})();

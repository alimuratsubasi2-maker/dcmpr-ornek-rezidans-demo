"use strict";
(() => {
  const { towers, flats, units, cars } = window.DEMO;
  const $ = (s) => document.querySelector(s);
  const NS = "http://www.w3.org/2000/svg";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const STATUS = { satista: "Satışta", opsiyon: "Opsiyonlu", satildi: "Satıldı" };
  const current = { type: "2+1", unit: null, where: "", room: "salon" };
  const num = (n) => n.toLocaleString("tr-TR");
  const viewer = window.Pano($("#pano"), $("#spots"));
  let buildingScroll = 0;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // bölüm değiştirir; binadan çıkarken kaydırma yeri hatırlanır
  function activate(id) {
    const from = document.querySelector(".view.on").id;
    if (from === id) return;
    if (from === "building") buildingScroll = window.scrollY;
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("on", v.id === id));
    document.querySelectorAll("nav button").forEach((b) => b.classList.toggle("on", b.dataset.go === id));
    window.scrollTo(0, id === "building" ? buildingScroll : 0);
  }

  function show(id) {
    if (id === "tour") {
      if (!$("#pano").dataset.pano) return openRoom(current.room);
      activate(id);
      viewer?.draw();
      return;
    }
    activate(id);
  }

  const freeCount = (block, floor) => units[`${block}${floor}`].filter((u) => u.status === "satista").length;
  const area = (type) => Math.round(flats[type].rooms.reduce((s, r) => s + r.area, 0));

  function fillUnits(list, block, floor) {
    list.replaceChildren(...units[`${block}${floor}`].map((u, i) => {
      const b = el("button", `unit ${u.status}`);
      b.append(el("strong", "", u.type), el("span", "side", `No ${u.no} · ${u.side}`), el("span", "badge", STATUS[u.status]));
      b.addEventListener("click", () => openUnit(u, block, floor));
      const li = el("li");
      li.style.animationDelay = `${i * 70}ms`;
      li.appendChild(b);
      return li;
    }));
  }

  // --- daire planı ---
  function polygon(svg, points, label, onClick) {
    const p = document.createElementNS(NS, "polygon");
    p.setAttribute("points", points.map((q) => q.join(",")).join(" "));
    p.setAttribute("tabindex", "0");
    p.setAttribute("role", "button");
    p.setAttribute("aria-label", label);
    p.addEventListener("click", onClick);
    p.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); }
    });
    svg.appendChild(p);
    return p;
  }

  function renderPlan() {
    const { type, unit, where } = current;
    const flat = flats[type];
    $("#plan-img").src = `assets/plan_${type[0]}.jpg`;
    $("#flat-title").textContent = unit ? `${where} · No ${unit.no} · ${type}` : `Örnek daire · ${type}`;
    $("#flat-status").textContent = unit ? `${unit.side} · ${STATUS[unit.status]}` : "Odaya dokunun, içine girin.";
    $("#total").textContent = num(area(type));
    document.querySelectorAll("#typebar button").forEach((b) => b.classList.toggle("on", b.dataset.type === type));
    const svg = $("#rooms-svg");
    const list = $("#room-list");
    svg.replaceChildren();
    list.replaceChildren();
    flat.rooms.forEach((r) => {
      const poly = polygon(svg, r.points, `${r.label}, ${r.area} metrekare`, () => openRoom(r.id));
      const b = el("button");
      b.append(el("span", "", r.label), el("span", "", `${num(r.area)} m²`));
      b.addEventListener("click", () => openRoom(r.id));
      ["pointerenter", "focus"].forEach((ev) => b.addEventListener(ev, () => poly.classList.add("hot")));
      ["pointerleave", "blur"].forEach((ev) => b.addEventListener(ev, () => poly.classList.remove("hot")));
      const li = el("li");
      li.appendChild(b);
      list.appendChild(li);
    });
  }

  function setType(type, unit = null, where = "") {
    Object.assign(current, { type, unit, where, room: "salon" });
    delete $("#pano").dataset.pano;
    renderPlan();
  }

  function openUnit(unit, block, floor) {
    setType(unit.type, unit, `${block} Blok · ${floor}. kat`);
    openRoom("salon");
  }

  // --- 360° gezinti ---
  function openRoom(id) {
    const flat = flats[current.type];
    const room = flat.rooms.find((r) => r.id === id);
    const pano = flat.panos[id];
    current.room = id;
    $("#unit-name").textContent = current.unit ? `${current.where} · No ${current.unit.no}` : "Örnek daire";
    $("#room-name").textContent = room.label;
    $("#room-area").textContent = `${current.type} · ${num(room.area)} m²`;
    $("#roombar").replaceChildren(...flat.rooms.map((r) => {
      const b = el("button", r.id === id ? "on" : "", r.label);
      b.addEventListener("click", () => openRoom(r.id));
      return b;
    }));
    activate("tour");
    if (!viewer) {
      $("#pano-error").textContent = "Tarayıcınız 360° görünümü desteklemiyor (WebGL kapalı).";
      return;
    }
    $("#pano-error").textContent = "";
    const spots = pano.spots.map((s) => ({
      yaw: s.yaw,
      pitch: s.pitch,
      label: flat.rooms.find((r) => r.id === s.to).label,
      go: () => viewer.walk(s.yaw).then(() => openRoom(s.to)),
    }));
    viewer.open(pano.img, pano.yaw, spots).catch(() => {
      $("#pano-error").textContent = "Oda görüntüsü yüklenemedi. Sayfayı yenileyip tekrar deneyin.";
    });
  }

  $("#fullscreen").addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else $("#tour .stage").requestFullscreen?.().then(() => viewer?.draw());
  });
  document.addEventListener("fullscreenchange", () => viewer?.draw());

  ["2+1", "3+1"].forEach((type) => {
    const b = el("button", "", `${type} örnek daire`);
    b.dataset.type = type;
    b.addEventListener("click", () => setType(type));
    $("#typebar").appendChild(b);
  });

  document.querySelectorAll("nav button").forEach((b) => b.addEventListener("click", () => show(b.dataset.go)));
  document.querySelectorAll(".switch button").forEach((b) => b.addEventListener("click", () => {
    $("#building").classList.toggle("night", b.dataset.time === "night");
    document.querySelectorAll(".switch button").forEach((o) => o.classList.toggle("on", o === b));
  }));

  $("#free-count").textContent = `${num(Object.values(units).flat().filter((u) => u.status === "satista").length)} daire satışta`;
  window.Fx.sky($("#tower .sky"));
  window.Fx.dust($("#dust"));
  window.Fx.cars($("#tower .cars"), cars);
  window.Tower({ towers, renderUnits: fillUnits, freeCount });
  renderPlan();

  // daire planı fareyle hafifçe eğilir
  const planStage = $("#plan .stage");
  if (!reduce) {
    planStage.addEventListener("pointermove", (e) => {
      const r = planStage.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      planStage.style.transform = `perspective(1100px) rotateX(${-y * 7}deg) rotateY(${x * 7}deg)`;
    });
    planStage.addEventListener("pointerleave", () => { planStage.style.transform = ""; });
  }
})();

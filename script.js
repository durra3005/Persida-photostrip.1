
/* =========================================================
   PERSIDA 12 PHOTOBOOTH
   COMPLETE JAVASCRIPT
========================================================= */

/* PASTE YOUR GOOGLE APPS SCRIPT WEB APP URL HERE */
const APPS_SCRIPT_URL = "PASTE_YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL_HERE";

const W = 600;
const H = 1800;
const OUTPUT_W = 1080;
const OUTPUT_H = 1920;
const FINAL_STRIP_SCALE = 0.76;

const $ = id => document.getElementById(id);

const ORIGINAL_TEMPLATE = {
  photoCount: 3,
  layoutStyle: "classic",
  stripBackground: "#fffaf5",
  photoFilter: "none",
  frameStyle: "solid",
  frameShape: "rounded",
  frameColor: "#ffffff",
  frameWidth: 6,
  frameRadius: 12,

  backdropColor: "#f7dce5",
  backdropColor2: "#fff4f5",
  backdropStyle: "polkadot",
  backdropImage: null,

  slots: [],
  footer: [
    "PERSIDA",
    "appreciation night with Persida 12",
    "17.11.2026"
  ],

  texts: [],
  elements: []
};

let defaultTemplate = normaliseTemplate(ORIGINAL_TEMPLATE);
let workingTemplate = normaliseTemplate(ORIGINAL_TEMPLATE);
let activeSessionTemplate = normaliseTemplate(ORIGINAL_TEMPLATE);

let photos = [];
let liveClips = [];
let stream = null;

let staticBlob = null;
let liveBlob = null;
let staticURL = null;
let liveURL = null;

let loadedImages = new Map();

let draggingElement = -1;
let draggingText = -1;
let elementCounter = 0;
let textCounter = 0;
let captureBusy = false;

/* =========================================================
   BASIC HELPERS
========================================================= */

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function normaliseTemplate(source) {
  const t = {
    ...clone(ORIGINAL_TEMPLATE),
    ...(source || {})
  };

  t.photoCount = Number(t.photoCount) === 4 ? 4 : 3;
  t.layoutStyle = t.layoutStyle || "classic";
  t.slots = Array.isArray(t.slots) ? t.slots : [];
  t.texts = Array.isArray(t.texts) ? t.texts : [];
  t.elements = Array.isArray(t.elements) ? t.elements : [];
  t.footer = Array.isArray(t.footer)
    ? t.footer
    : clone(ORIGINAL_TEMPLATE.footer);

  return t;
}

function showPage(id) {
  ["homePage", "studioPage", "cameraPage", "resultPage"].forEach(page => {
    $(page).classList.toggle("hidden", page !== id);
  });

  window.scrollTo(0, 0);
}

function goHome() {
  stopCamera();
  showPage("homePage");
}

function waitForFonts() {
  return document.fonts?.ready || Promise.resolve();
}

function loadImage(src) {
  return new Promise(resolve => {
    if (!src) return resolve(null);

    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function preloadElementImages(t) {
  const sources = [
    ...(t.elements || []).map(el => el.image),
    ...(t.slots || []).map(slot => slot.image),
    t.backdropImage
  ].filter(Boolean);

  await Promise.all(sources.map(async src => {
    if (loadedImages.has(src)) return;

    const img = await loadImage(src);
    if (img) loadedImages.set(src, img);
  }));
}

function readFileData(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function canvasToBlob(canvas, type = "image/png") {
  return new Promise(resolve => canvas.toBlob(resolve, type));
}

function drawImageCover(ctx, img, x, y, w, h) {
  if (!img) return;

  const scale = Math.max(w / img.width, h / img.height);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (img.width - sw) / 2;
  const sy = (img.height - sh) / 2;

  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function roundedPath(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));

  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function framePath(ctx, x, y, w, h, t) {
  const shape = t.frameShape || "rounded";
  const r = Number(t.frameRadius) || 0;

  ctx.beginPath();

  if (shape === "oval") {
    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  } else if (shape === "arch") {
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + w / 2);
    ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  } else if (shape === "square") {
    ctx.rect(x, y, w, h);
  } else {
    roundedPath(ctx, x, y, w, h, r);
  }
}

function photoFilterValue(filter) {
  switch (filter) {
    case "soft": return "brightness(1.05) saturate(.82)";
    case "warm": return "sepia(.22) saturate(1.2)";
    case "bw": return "grayscale(1)";
    case "vintage": return "sepia(.35) contrast(.9) saturate(.8)";
    default: return "none";
  }
}

/* =========================================================
   PHOTO SLOT POSITIONS
========================================================= */

function getSlots(t) {
  const count = t.photoCount;
  const layout = t.layoutStyle || "classic";

  const settings = {
    classic: { top: 65, gap: 35 },
    compact: { top: 65, gap: 20 },
    wide: { top: 45, gap: 25 },
    polaroid: { top: 55, gap: 35 },
    film: { top: 65, gap: 25 }
  };

  const config = settings[layout] || settings.classic;
  const bottom = 1400;
  const available = bottom - config.top - config.gap * (count - 1);
  const defaultHeight = available / count;

  return Array.from({ length: count }, (_, i) => {
    const saved = t.slots?.[i] || {};

    return {
      x: Number(saved.x ?? 60),
      y: Number(saved.y ?? config.top + i * (defaultHeight + config.gap)),
      w: Number(saved.w ?? 480),
      h: Number(saved.h ?? defaultHeight),
      color: saved.color || null,
      image: saved.image || null
    };
  });
}

/* =========================================================
   DRAW PHOTOS AND FRAMES
========================================================= */

function drawPhoto(ctx, photo, slot, t, index, videoList = []) {
  if (!slot) return;

  const { x, y, w, h } = slot;
  const border = Math.max(0, Number(t.frameWidth) || 0);

  ctx.save();

  if (t.frameStyle !== "none" && border > 0) {
    ctx.fillStyle = t.frameColor || "#ffffff";

    const extra = t.frameStyle === "polaroid" ? 24 : 0;

    ctx.fillRect(
      x - border,
      y - border,
      w + border * 2,
      h + border * 2 + extra
    );
  }

  const inset = t.frameStyle === "polaroid" ? 8 : border;
  const px = x + inset;
  const py = y + inset;
  const pw = w - inset * 2;
  const ph = h - inset * 2;

  framePath(ctx, px, py, pw, ph, t);
  ctx.save();
  ctx.clip();

  ctx.filter = photoFilterValue(t.photoFilter);

  const uploaded = slot.image ? loadedImages.get(slot.image) : null;
  const video = videoList[index];

  if (video && video.readyState >= 2 && !slot.image && !slot.color) {
    drawImageCover(ctx, video, px, py, pw, ph);
  } else if (uploaded) {
    drawImageCover(ctx, uploaded, px, py, pw, ph);
  } else if (slot.color) {
    ctx.fillStyle = slot.color;
    ctx.fillRect(px, py, pw, ph);
  } else if (photo) {
    drawImageCover(ctx, photo, px, py, pw, ph);
  } else {
    ctx.fillStyle = "#eadce0";
    ctx.fillRect(px, py, pw, ph);
  }

  ctx.restore();

  if (t.frameStyle === "double") {
    ctx.strokeStyle = t.frameColor;
    ctx.lineWidth = Math.max(2, border / 2);
    framePath(ctx, x - 3, y - 3, w + 6, h + 6, t);
    ctx.stroke();
  }

  if (t.frameStyle === "dashed") {
    ctx.strokeStyle = t.frameColor;
    ctx.lineWidth = Math.max(2, border);
    ctx.setLineDash([14, 10]);
    framePath(ctx, x, y, w, h, t);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}

function drawStrip(ctx, t, photoList = photos, videoList = []) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = t.stripBackground || "#fffaf5";
  ctx.fillRect(0, 0, W, H);

  const slots = getSlots(t);

  slots.forEach((slot, i) => {
    drawPhoto(ctx, photoList[i], slot, t, i, videoList);
  });

  (t.texts || []).forEach(item => {
    ctx.save();
    ctx.font = `${item.weight || "normal"} ${item.size || 42}px "${item.font || "Georgia"}"`;
    ctx.fillStyle = item.color || "#9b657a";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(item.text || "", item.x, item.y);
    ctx.restore();
  });

  (t.elements || []).forEach(el => {
    ctx.save();

    if (el.image) {
      const img = loadedImages.get(el.image);

      if (img) {
        const w = el.w || el.size || 70;
        const h = el.h || el.size || 70;
        ctx.drawImage(img, el.x - w / 2, el.y - h / 2, w, h);
      }
    } else {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `${el.size || 65}px serif`;
      ctx.fillText(el.symbol || "♡", el.x, el.y);
    }

    ctx.restore();
  });
}

function drawFooter(ctx, t) {
  const lines = t.footer || [];

  ctx.save();
  ctx.textAlign = "center";
  ctx.fillStyle = "#9b7180";

  ctx.font = "bold 34px Georgia";
  ctx.fillText(lines[0] || "", W / 2, 1510);

  ctx.font = "22px Georgia";
  ctx.fillText(lines[1] || "", W / 2, 1555);

  ctx.font = "24px Georgia";
  ctx.fillText(lines[2] || "", W / 2, 1600);

  ctx.restore();
}

/* =========================================================
   DESIGN STUDIO
========================================================= */

function renderStudio() {
  const stage = $("stagePreview");
  const t = workingTemplate;

  if (t.backdropImage) {
    stage.style.backgroundImage = `url("${t.backdropImage}")`;
    stage.style.backgroundSize = "cover";
    stage.style.backgroundPosition = "center";
  } else {
    stage.style.backgroundImage = "none";

    if (t.backdropStyle === "gradient") {
      stage.style.background =
        `linear-gradient(135deg, ${t.backdropColor}, ${t.backdropColor2})`;
    } else if (t.backdropStyle === "polkadot") {
      stage.style.backgroundColor = t.backdropColor;
      stage.style.backgroundImage =
        `radial-gradient(${t.backdropColor2} 2px, transparent 2px)`;
      stage.style.backgroundSize = "22px 22px";
    } else {
      stage.style.background = t.backdropColor;
    }
  }

  const canvas = $("studioStrip");
  const ctx = canvas.getContext("2d");

  preloadElementImages(t).then(async () => {
    await waitForFonts();
    drawStrip(ctx, t);
    drawFooter(ctx, t);
  });
}

function openStudio() {
  workingTemplate = normaliseTemplate(defaultTemplate);

  loadStudioControls();
  buildSlotEditors();
  buildTextEditors();
  buildElementEditors();

  showPage("studioPage");
  renderStudio();
}

function loadStudioControls() {
  const t = workingTemplate;

  $("photoCount").value = t.photoCount;
  $("layoutStyle").value = t.layoutStyle;
  $("stripColor").value = t.stripBackground;
  $("photoFilter").value = t.photoFilter;
  $("frameStyle").value = t.frameStyle;
  $("frameColor").value = t.frameColor;
  $("frameWidth").value = t.frameWidth;
  $("frameRadius").value = t.frameRadius;

  $("backdropColor").value = t.backdropColor;
  $("backdropColor2").value = t.backdropColor2;
  $("backdropStyle").value = t.backdropStyle;

  $("footer1").value = t.footer[0] || "";
  $("footer2").value = t.footer[1] || "";
  $("footer3").value = t.footer[2] || "";

  $("zoomSlider").value = 70;
  $("zoomLabel").textContent = "70%";
  updateZoom(70);
}

function updateTemplate(key, value) {
  workingTemplate[key] = value;
  renderStudio();
}

function changePhotoCount(value) {
  workingTemplate.photoCount = Number(value) === 4 ? 4 : 3;
  workingTemplate.slots = [];

  buildSlotEditors();
  renderStudio();
}

function changeLayout(value) {
  workingTemplate.layoutStyle = value;
  workingTemplate.slots = [];

  buildSlotEditors();
  renderStudio();
}

function updateFooter() {
  workingTemplate.footer = [
    $("footer1").value,
    $("footer2").value,
    $("footer3").value
  ];

  renderStudio();
}

function updateZoom(value) {
  $("studioStrip").style.height = value + "%";
  $("zoomLabel").textContent = value + "%";
}

function useForSession() {
  try {
    localStorage.setItem(
      "persida12_next_session_template",
      JSON.stringify(workingTemplate)
    );

    alert("Design saved for the next photo session!");
  } catch (error) {
    alert("Unable to save. Try using smaller images.");
  }
}

function saveDefault() {
  try {
    localStorage.setItem(
      "persida12_default_template",
      JSON.stringify(workingTemplate)
    );

    defaultTemplate = normaliseTemplate(workingTemplate);
    alert("Your design has been saved as the default template!");
  } catch (error) {
    alert("Unable to save. Try using smaller images.");
  }
}

function getPendingTemplate() {
  try {
    const raw = localStorage.getItem("persida12_next_session_template");
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    return null;
  }
}

/* =========================================================
   INDIVIDUAL SLOT EDITORS
========================================================= */

function buildSlotEditors() {
  const box = $("slotEditors");
  box.innerHTML = "";

  const slots = getSlots(workingTemplate);

  slots.forEach((slot, i) => {
    const div = document.createElement("div");
    div.className = "slot-editor";

    div.innerHTML = `
      <strong>PHOTO FRAME ${i + 1}</strong>

      <div class="field">
        <label>FRAME WIDTH</label>
        <input type="range" min="250" max="520"
          value="${slot.w}" data-index="${i}" data-key="w">
      </div>

      <div class="field">
        <label>FRAME HEIGHT</label>
        <input type="range" min="180" max="550"
          value="${slot.h}" data-index="${i}" data-key="h">
      </div>

      <div class="field">
        <label>FRAME COLOUR</label>
        <input type="color"
          value="${slot.color || "#eadce0"}"
          data-index="${i}" data-key="color">
      </div>

      <div class="field">
        <label>UPLOAD PHOTO FOR THIS FRAME</label>
        <input type="file" accept="image/*" data-upload="${i}">
      </div>

      <button class="small-btn" data-remove="${i}">
        USE CAMERA PHOTO / RESET FRAME
      </button>
    `;

    box.appendChild(div);
  });

  box.querySelectorAll("[data-key]").forEach(input => {
    input.addEventListener("input", () => {
      const i = Number(input.dataset.index);
      const key = input.dataset.key;
      const slots = getSlots(workingTemplate);

      slots[i][key] = key === "color"
        ? input.value
        : Number(input.value);

      workingTemplate.slots = slots;
      renderStudio();
    });
  });

  box.querySelectorAll("[data-upload]").forEach(input => {
    input.addEventListener("change", async () => {
      const file = input.files[0];
      if (!file || !file.type.startsWith("image/")) return;

      try {
        const data = await readFileData(file);
        const img = await loadImage(data);

        if (!img) throw Error("Image could not be loaded.");

        loadedImages.set(data, img);

        const slots = getSlots(workingTemplate);
        const index = Number(input.dataset.upload);

        slots[index].image = data;
        slots[index].color = null;

        workingTemplate.slots = slots;
        renderStudio();
      } catch (error) {
        alert(error.message);
      }
    });
  });

  box.querySelectorAll("[data-remove]").forEach(button => {
    button.addEventListener("click", () => {
      const slots = getSlots(workingTemplate);
      const index = Number(button.dataset.remove);

      slots[index].image = null;
      slots[index].color = null;

      workingTemplate.slots = slots;
      buildSlotEditors();
      renderStudio();
    });
  });
}

/* =========================================================
   TEXT EDITORS
========================================================= */

function addText() {
  const value = $("newText").value.trim();

  if (!value) {
    alert("Please enter your text first.");
    return;
  }

  workingTemplate.texts.push({
    id: ++textCounter,
    text: value,
    font: $("newFont").value,
    size: Number($("newSize").value) || 42,
    color: $("newColor").value,
    x: W / 2,
    y: 900,
    weight: "normal"
  });

  $("newText").value = "";
  buildTextEditors();
  renderStudio();
}

function buildTextEditors() {
  const box = $("textEditors");
  box.innerHTML = "";

  workingTemplate.texts.forEach((item, i) => {
    const div = document.createElement("div");
    div.className = "slot-editor";

    div.innerHTML = `
      <strong>TEXT ${i + 1}</strong>
      <div class="field">
        <input type="text" data-index="${i}" data-key="text">
      </div>
      <div class="two-col">
        <div class="field">
          <label>FONT SIZE</label>
          <input type="number" min="12" max="150"
            data-index="${i}" data-key="size">
        </div>
        <div class="field">
          <label>COLOUR</label>
          <input type="color" data-index="${i}" data-key="color">
        </div>
      </div>
      <button class="small-btn" data-delete="${i}">DELETE TEXT</button>
    `;

    box.appendChild(div);

    div.querySelector('[data-key="text"]').value = item.text;
    div.querySelector('[data-key="size"]').value = item.size;
    div.querySelector('[data-key="color"]').value = item.color;
  });

  box.querySelectorAll("[data-key]").forEach(input => {
    input.addEventListener("input", () => {
      const item = workingTemplate.texts[Number(input.dataset.index)];
      const key = input.dataset.key;

      item[key] = key === "size" ? Number(input.value) : input.value;
      renderStudio();
    });
  });

  box.querySelectorAll("[data-delete]").forEach(button => {
    button.addEventListener("click", () => {
      workingTemplate.texts.splice(Number(button.dataset.delete), 1);
      buildTextEditors();
      renderStudio();
    });
  });
}

/* =========================================================
   STICKERS AND ELEMENTS
========================================================= */

function addSticker() {
  workingTemplate.elements.push({
    id: ++elementCounter,
    symbol: $("stickerChoice").value,
    x: W / 2,
    y: 900,
    size: 65
  });

  buildElementEditors();
  renderStudio();
}

function buildElementEditors() {
  const box = $("elementEditors");
  box.innerHTML = "";

  workingTemplate.elements.forEach((el, i) => {
    const div = document.createElement("div");
    div.className = "slot-editor";

    div.innerHTML = `
      <strong>ELEMENT ${i + 1}</strong>
      <div class="field">
        <label>SIZE</label>
        <input type="range" min="20" max="200"
          value="${el.size || el.w || 65}" data-index="${i}">
      </div>
      <button class="small-btn" data-delete="${i}">DELETE ELEMENT</button>
    `;

    box.appendChild(div);
  });

  box.querySelectorAll("input").forEach(input => {
    input.addEventListener("input", () => {
      const el = workingTemplate.elements[Number(input.dataset.index)];

      el.size = Number(input.value);
      el.w = Number(input.value);
      el.h = Number(input.value);

      renderStudio();
    });
  });

  box.querySelectorAll("[data-delete]").forEach(button => {
    button.addEventListener("click", () => {
      workingTemplate.elements.splice(Number(button.dataset.delete), 1);
      buildElementEditors();
      renderStudio();
    });
  });
}

async function uploadElement(e) {
  const file = e.target.files[0];
  if (!file || !file.type.startsWith("image/")) return;

  try {
    const data = await readFileData(file);
    const img = await loadImage(data);

    if (!img) throw Error("The image could not be loaded.");

    loadedImages.set(data, img);

    workingTemplate.elements.push({
      id: ++elementCounter,
      image: data,
      x: W / 2,
      y: 900,
      size: 100,
      w: 100,
      h: 100
    });

    buildElementEditors();
    renderStudio();
  } catch (error) {
    alert(error.message);
  }

  e.target.value = "";
}

/* =========================================================
   BACKDROP UPLOAD
========================================================= */

async function uploadBackdrop(e) {
  const file = e.target.files[0];
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    alert("Please select an image.");
    return;
  }

  try {
    const data = await readFileData(file);
    const img = await loadImage(data);

    if (!img) throw Error("The image could not be loaded.");

    loadedImages.set(data, img);
    workingTemplate.backdropImage = data;

    renderStudio();
  } catch (error) {
    alert(error.message);
  }

  e.target.value = "";
}

function removeBackdrop() {
  workingTemplate.backdropImage = null;
  $("backdropUpload").value = "";
  renderStudio();
}

/* =========================================================
   DRAG TEXT AND DECORATIONS
========================================================= */

function pointerDown(e) {
  const rect = e.currentTarget.getBoundingClientRect();

  const x = (e.clientX - rect.left) / rect.width * W;
  const y = (e.clientY - rect.top) / rect.height * H;

  let best = -1;
  let bestD = Infinity;

  workingTemplate.elements.forEach((el, i) => {
    const d = Math.hypot(x - el.x, y - el.y);

    if (d < bestD && d < Math.max(55, el.size || el.w || 60)) {
      best = i;
      bestD = d;
    }
  });

  if (best >= 0) {
    draggingElement = best;
    e.currentTarget.setPointerCapture(e.pointerId);
    return;
  }

  workingTemplate.texts.forEach((item, i) => {
    const d = Math.hypot(x - item.x, y - item.y);

    if (d < bestD && d < Math.max(70, (item.size || 42) * 2)) {
      best = i;
      bestD = d;
    }
  });

  if (best >= 0) {
    draggingText = best;
    e.currentTarget.setPointerCapture(e.pointerId);
  }
}

function pointerMove(e) {
  if (draggingElement < 0 && draggingText < 0) return;

  const rect = e.currentTarget.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width * W;
  const y = (e.clientY - rect.top) / rect.height * H;

  if (draggingElement >= 0) {
    const el = workingTemplate.elements[draggingElement];
    el.x = x;
    el.y = y;
  }

  if (draggingText >= 0) {
    const item = workingTemplate.texts[draggingText];
    item.x = x;
    item.y = y;
  }

  renderStudio();
}

function pointerUp() {
  draggingElement = -1;
  draggingText = -1;
}

/* =========================================================
   BACKDROP AND FINAL IMAGE
========================================================= */

async function drawBackdrop(ctx, t) {
  const a = t.backdropColor || "#f7dce5";
  const b = t.backdropColor2 || "#fff4f5";

  if (t.backdropImage) {
    const img = loadedImages.get(t.backdropImage) ||
      await loadImage(t.backdropImage);

    if (img) {
      drawImageCover(ctx, img, 0, 0, OUTPUT_W, OUTPUT_H);
      return;
    }
  }

  if (t.backdropStyle === "gradient") {
    const gradient = ctx.createLinearGradient(0, 0, OUTPUT_W, OUTPUT_H);
    gradient.addColorStop(0, a);
    gradient.addColorStop(1, b);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, OUTPUT_W, OUTPUT_H);
  } else {
    ctx.fillStyle = a;
    ctx.fillRect(0, 0, OUTPUT_W, OUTPUT_H);

    if (t.backdropStyle === "polkadot") {
      ctx.fillStyle = b;

      for (let y = 15; y < OUTPUT_H; y += 44) {
        for (let x = 15; x < OUTPUT_W; x += 44) {
          ctx.beginPath();
          ctx.arc(x, y, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
}

function drawStripOnBackdrop(ctx, strip) {
  const h = OUTPUT_H * FINAL_STRIP_SCALE;
  const w = h / 3;

  const x = (OUTPUT_W - w) / 2;
  const y = (OUTPUT_H - h) / 2;

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.20)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.drawImage(strip, x, y, w, h);
  ctx.restore();
}

async function makeFinalCanvas() {
  await preloadElementImages(activeSessionTemplate);
  await waitForFonts();

  const canvas = document.createElement("canvas");
  canvas.width = OUTPUT_W;
  canvas.height = OUTPUT_H;

  const ctx = canvas.getContext("2d");

  await drawBackdrop(ctx, activeSessionTemplate);

  const strip = document.createElement("canvas");
  strip.width = W;
  strip.height = H;

  const sx = strip.getContext("2d");

  drawStrip(sx, activeSessionTemplate, photos);
  drawFooter(sx, activeSessionTemplate);

  drawStripOnBackdrop(ctx, strip);

  return canvas;
}

/* =========================================================
   CAMERA
========================================================= */

async function openCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw Error("Camera access requires HTTPS. Open your GitHub Pages HTTPS link.");
  }

  stream = await navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: "user",
      width: { ideal: 1280 },
      height: { ideal: 960 }
    },
    audio: true
  });

  $("cameraVideo").srcObject = stream;
  await $("cameraVideo").play();
}

function stopCamera() {
  if (stream) {
    stream.getTracks().forEach(track => track.stop());
    stream = null;
  }

  $("cameraVideo").srcObject = null;
}

async function startSession() {
  try {
    const saved = getPendingTemplate();

    activeSessionTemplate = normaliseTemplate(saved || defaultTemplate);

    photos = [];
    liveClips = [];

    $("progressInner").style.width = "0%";
    $("captureBtn").disabled = true;

    showPage("cameraPage");
    $("cameraStatus").textContent = "Allow camera access when prompted...";

    await openCamera();

    $("cameraStatus").textContent =
      `Camera ready. Your ${activeSessionTemplate.photoCount}-photo session is ready.`;

    $("captureBtn").disabled = false;
  } catch (error) {
    $("cameraStatus").textContent = error.message;
    alert(error.message);
  }
}

function countdown(seconds) {
  return new Promise(resolve => {
    let number = seconds;
    $("cameraCount").textContent = number;

    const tick = () => {
      if (number <= 0) {
        $("cameraCount").textContent = "";
        resolve();
        return;
      }

      $("cameraCount").textContent = number;
      number--;
      setTimeout(tick, 1000);
    };

    tick();
  });
}

function captureStill() {
  const video = $("cameraVideo");
  const canvas = document.createElement("canvas");

  canvas.width = video.videoWidth || 1280;
  canvas.height = video.videoHeight || 960;

  const ctx = canvas.getContext("2d");

  // Mirror selfie photos to match the camera preview.
  ctx.translate(canvas.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

  return loadImage(canvas.toDataURL("image/jpeg", 0.92));
}

function recordCameraClip(duration = 2500) {
  return new Promise(resolve => {
    if (!stream || typeof MediaRecorder === "undefined") {
      resolve(null);
      return;
    }

    const mime = [
      "video/mp4",
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm"
    ].find(type => MediaRecorder.isTypeSupported?.(type));

    let recorder;

    try {
      recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime })
        : new MediaRecorder(stream);
    } catch (error) {
      resolve(null);
      return;
    }

    const chunks = [];

    recorder.ondataavailable = event => {
      if (event.data?.size) chunks.push(event.data);
    };

    recorder.onerror = () => resolve(null);

    recorder.onstop = () => {
      resolve(chunks.length
        ? new Blob(chunks, { type: recorder.mimeType || "video/webm" })
        : null);
    };

    recorder.start();

    setTimeout(() => {
      if (recorder.state !== "inactive") recorder.stop();
    }, duration);
  });
}

async function beginCapture() {
  if (captureBusy) return;

  captureBusy = true;
  $("captureBtn").disabled = true;

  photos = [];
  liveClips = [];

  const total = activeSessionTemplate.photoCount;

  try {
    for (let i = 0; i < total; i++) {
      $("cameraStatus").textContent = `PHOTO ${i + 1} OF ${total}`;
      $("progressInner").style.width = `${(i / total) * 100}%`;

      await countdown(3);

      // Record a short moving clip for this photo.
      const clipPromise = recordCameraClip(2500);

      // Capture the still image during the same camera moment.
      const photo = await captureStill();
      const clip = await clipPromise;

      if (!photo) {
        throw Error("Could not capture photo. Please try again.");
      }

      photos.push(photo);
      liveClips.push(clip);

      $("progressInner").style.width = `${((i + 1) / total) * 100}%`;

      if (i < total - 1) {
        $("cameraStatus").textContent = "Lovely! Get ready for the next photo...";
        await wait(700);
      }
    }

    $("cameraStatus").textContent = "Preparing your memories...";
    stopCamera();

    await showResult();
  } catch (error) {
    alert(error.message);
    stopCamera();
    $("cameraStatus").textContent = error.message;
  } finally {
    captureBusy = false;
  }
}

/* =========================================================
   LIVE MEMORY VIDEO
========================================================= */

async function makeLiveComposite() {
  if (
    !liveClips.some(Boolean) ||
    typeof MediaRecorder === "undefined" ||
    !HTMLCanvasElement.prototype.captureStream
  ) {
    return null;
  }

  const videos = [];
  const urls = [];
  let outputStream = null;

  try {
    for (const clip of liveClips) {
      if (!clip) {
        videos.push(null);
        continue;
      }

      const video = document.createElement("video");
      const url = URL.createObjectURL(clip);

      urls.push(url);

      video.src = url;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = "auto";

      await new Promise((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(Error("Live clip loading timed out.")),
          10000
        );

        video.onloadeddata = () => {
          clearTimeout(timeout);
          resolve();
        };

        video.onerror = () => {
          clearTimeout(timeout);
          reject(Error("Live clip could not load."));
        };

        video.load();
      });

      videos.push(video);
    }

    await Promise.all(
      videos.filter(Boolean).map(async video => {
        try {
          await video.play();
        } catch (error) {
          console.warn("A video could not start:", error);
        }
      })
    );

    await preloadElementImages(activeSessionTemplate);

    const output = document.createElement("canvas");
    output.width = OUTPUT_W;
    output.height = OUTPUT_H;

    const ctx = output.getContext("2d");

    const background = document.createElement("canvas");
    background.width = OUTPUT_W;
    background.height = OUTPUT_H;

    await drawBackdrop(background.getContext("2d"), activeSessionTemplate);

    const strip = document.createElement("canvas");
    strip.width = W;
    strip.height = H;

    const stripContext = strip.getContext("2d");

    function drawFrame() {
      drawStrip(
        stripContext,
        activeSessionTemplate,
        photos,
        videos
      );

      drawFooter(stripContext, activeSessionTemplate);

      ctx.clearRect(0, 0, OUTPUT_W, OUTPUT_H);
      ctx.drawImage(background, 0, 0);
      drawStripOnBackdrop(ctx, strip);
    }

    drawFrame();

    outputStream = output.captureStream(24);

    const mime = [
      "video/mp4",
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm"
    ].find(type => MediaRecorder.isTypeSupported?.(type));

    const recorder = mime
      ? new MediaRecorder(outputStream, { mimeType: mime })
      : new MediaRecorder(outputStream);

    const chunks = [];

    const resultPromise = new Promise(resolve => {
      recorder.ondataavailable = event => {
        if (event.data?.size) chunks.push(event.data);
      };

      recorder.onerror = () => resolve(null);

      recorder.onstop = () => {
        const blob = new Blob(chunks, {
          type: recorder.mimeType || "video/webm"
        });

        resolve(blob.size ? blob : null);
      };
    });

    recorder.start();

    const duration = 5000;
    const start = performance.now();

    await new Promise(resolve => {
      function render(now) {
        drawFrame();

        if (now - start < duration) {
          requestAnimationFrame(render);
        } else {
          resolve();
        }
      }

      requestAnimationFrame(render);
    });

    if (recorder.state !== "inactive") {
      recorder.stop();
    }

    return await resultPromise;
  } catch (error) {
    console.warn("Live composite unavailable:", error);
    return null;
  } finally {
    outputStream?.getTracks().forEach(track => track.stop());

    videos.filter(Boolean).forEach(video => {
      video.pause();
      video.removeAttribute("src");
      video.load();
    });

    urls.forEach(url => URL.revokeObjectURL(url));
  }
}

/* =========================================================
   RESULTS
========================================================= */

async function showResult() {
  showPage("resultPage");

  $("liveMessage").textContent = "Preparing your Live Memory...";
  $("uploadBtn").disabled = true;
  $("qrBox").classList.add("hidden");
  $("downloadLiveBtn").disabled = true;

  try {
    const canvas = await makeFinalCanvas();
    staticBlob = await canvasToBlob(canvas, "image/png");

    if (!staticBlob) {
      throw Error("Static photo could not be created.");
    }

    if (staticURL) URL.revokeObjectURL(staticURL);

    staticURL = URL.createObjectURL(staticBlob);
    $("staticPreview").src = staticURL;
    $("uploadBtn").disabled = false;
  } catch (error) {
    $("liveMessage").textContent = "Static photo error: " + error.message;
    return;
  }

  liveBlob = await makeLiveComposite();

  if (liveBlob) {
    if (liveURL) URL.revokeObjectURL(liveURL);

    liveURL = URL.createObjectURL(liveBlob);
    $("livePreview").src = liveURL;
    $("livePreview").classList.remove("hidden");
    $("downloadLiveBtn").disabled = false;

    $("liveMessage").textContent =
      "Your moving photostrip is ready. All photo frames are combined in one video.";
  } else {
    $("livePreview").removeAttribute("src");
    $("livePreview").classList.add("hidden");

    $("liveMessage").textContent =
      "This browser could not create the combined Live Memory. Your static photo is ready. Try the latest Safari or Chrome.";
  }

  localStorage.removeItem("persida12_next_session_template");
}

/* =========================================================
   DOWNLOAD
========================================================= */

function downloadFile(blob, name) {
  if (!blob) return;

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = name;

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function downloadStatic() {
  if (staticBlob) {
    downloadFile(staticBlob, "PERSIDA12-Static-Memory.png");
  }
}

function downloadLive() {
  if (!liveBlob) return;

  const extension = liveBlob.type.includes("mp4") ? "mp4" : "webm";

  downloadFile(liveBlob, `PERSIDA12-Live-Memory.${extension}`);
}

async function retake() {
  if (staticURL) URL.revokeObjectURL(staticURL);
  if (liveURL) URL.revokeObjectURL(liveURL);

  staticURL = null;
  liveURL = null;
  staticBlob = null;
  liveBlob = null;

  photos = [];
  liveClips = [];

  showPage("cameraPage");

  $("cameraStatus").textContent = "Preparing camera...";
  $("captureBtn").disabled = true;
  $("progressInner").style.width = "0%";

  try {
    await openCamera();

    $("cameraStatus").textContent = "Ready for another round!";
    $("captureBtn").disabled = false;
  } catch (error) {
    $("cameraStatus").textContent = error.message;
    alert(error.message);
  }
}

/* =========================================================
   UPLOAD TO GOOGLE DRIVE
========================================================= */

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onloadend = () => {
      resolve(String(reader.result).split(",")[1]);
    };

    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function uploadSession() {
  if (!staticBlob) {
    alert("Your static photo is not ready.");
    return;
  }

  if (
    !APPS_SCRIPT_URL ||
    APPS_SCRIPT_URL.includes("PASTE_YOUR")
  ) {
    alert(
      "Upload is not connected yet. Add your Google Apps Script Web App URL in script.js."
    );
    return;
  }

  $("uploadBtn").disabled = true;
  $("uploadMessage").textContent = "Uploading your memories...";
  $("qrBox").classList.remove("hidden");

  try {
    const files = [{
      name: "PERSIDA12-Static-Memory.png",
      mimeType: "image/png",
      data: await blobToBase64(staticBlob)
    }];

    for (let i = 0; i < photos.length; i++) {
      if (!photos[i]) continue;

      const canvas = document.createElement("canvas");
      canvas.width = photos[i].naturalWidth;
      canvas.height = photos[i].naturalHeight;

      canvas.getContext("2d").drawImage(photos[i], 0, 0);

      const blob = await canvasToBlob(canvas, "image/jpeg");

      files.push({
        name: `PERSIDA12-Original-Photo-${i + 1}.jpg`,
        mimeType: "image/jpeg",
        data: await blobToBase64(blob)
      });
    }

    if (liveBlob) {
      const extension = liveBlob.type.includes("mp4") ? "mp4" : "webm";

      files.push({
        name: `PERSIDA12-Live-Memory.${extension}`,
        mimeType: liveBlob.type,
        data: await blobToBase64(liveBlob)
      });
    }

    const response = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      body: JSON.stringify({
        action: "uploadBatch",
        sessionId: "PERSIDA12-" + Date.now(),
        files
      })
    });

    const result = await response.json();

    if (!result.ok || !result.folderUrl) {
      throw Error(result.message || "Upload failed.");
    }

    await generateQR(result.folderUrl);

    $("uploadMessage").textContent =
      "Your memories have been uploaded successfully! Scan the QR code to access them.";

    $("uploadBtn").textContent = "UPLOADED SUCCESSFULLY";
  } catch (error) {
    console.error(error);

    $("uploadMessage").textContent = "Upload failed: " + error.message;
    $("uploadBtn").disabled = false;
  }
}

/* =========================================================
   QR CODE
========================================================= */

async function generateQR(url) {
  const box = $("qrImage");
  box.innerHTML = "";

  if (!window.QRCode) {
    const script = document.createElement("script");

    script.src =
      "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";

    await new Promise((resolve, reject) => {
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  if (!window.QRCode) {
    throw Error("QR generator could not load.");
  }

  new QRCode(box, {
    text: url,
    width: 200,
    height: 200,
    colorDark: "#55454a",
    colorLight: "#ffffff",
    correctLevel: QRCode.CorrectLevel.H
  });
}

/* =========================================================
   EVENT LISTENERS
========================================================= */

function bindEvents() {
  $("openCameraBtn").addEventListener("click", startSession);
  $("openStudioBtn").addEventListener("click", openStudio);

  $("studioBackBtn").addEventListener("click", goHome);
  $("cameraBackBtn").addEventListener("click", goHome);

  $("captureBtn").addEventListener("click", beginCapture);

  $("refreshPreviewBtn").addEventListener("click", renderStudio);
  $("useSessionBtn").addEventListener("click", useForSession);
  $("saveDefaultBtn").addEventListener("click", saveDefault);

  $("photoCount").addEventListener("change", event =>
    changePhotoCount(event.target.value)
  );

  $("layoutStyle").addEventListener("change", event =>
    changeLayout(event.target.value)
  );

  $("stripColor").addEventListener("input", event =>
    updateTemplate("stripBackground", event.target.value)
  );

  $("photoFilter").addEventListener("change", event =>
    updateTemplate("photoFilter", event.target.value)
  );

  $("frameStyle").addEventListener("change", event =>
    updateTemplate("frameStyle", event.target.value)
  );

  $("frameColor").addEventListener("input", event =>
    updateTemplate("frameColor", event.target.value)
  );

  $("frameWidth").addEventListener("input", event =>
    updateTemplate("frameWidth", Number(event.target.value))
  );

  $("frameRadius").addEventListener("input", event =>
    updateTemplate("frameRadius", Number(event.target.value))
  );

  $("backdropColor").addEventListener("input", event =>
    updateTemplate("backdropColor", event.target.value)
  );

  $("backdropColor2").addEventListener("input", event =>
    updateTemplate("backdropColor2", event.target.value)
  );

  $("backdropStyle").addEventListener("change", event =>
    updateTemplate("backdropStyle", event.target.value)
  );

  $("backdropUpload").addEventListener("change", uploadBackdrop);
  $("removeBackdropBtn").addEventListener("click", removeBackdrop);

  $("zoomSlider").addEventListener("input", event =>
    updateZoom(event.target.value)
  );

  $("addTextBtn").addEventListener("click", addText);
  $("addStickerBtn").addEventListener("click", addSticker);
  $("elementUpload").addEventListener("change", uploadElement);

  ["footer1", "footer2", "footer3"].forEach(id => {
    $(id).addEventListener("input", updateFooter);
  });

  $("studioStrip").addEventListener("pointerdown", pointerDown);
  $("studioStrip").addEventListener("pointermove", pointerMove);
  $("studioStrip").addEventListener("pointerup", pointerUp);
  $("studioStrip").addEventListener("pointercancel", pointerUp);

  $("downloadStaticBtn").addEventListener("click", downloadStatic);
  $("downloadLiveBtn").addEventListener("click", downloadLive);
  $("uploadBtn").addEventListener("click", uploadSession);
  $("retakeBtn").addEventListener("click", retake);
}

/* =========================================================
   INITIALISE
========================================================= */

function initialise() {
  try {
    const saved = localStorage.getItem("persida12_default_template");

    if (saved) {
      defaultTemplate = normaliseTemplate(JSON.parse(saved));
    }
  } catch (error) {
    defaultTemplate = normaliseTemplate(ORIGINAL_TEMPLATE);
  }

  workingTemplate = normaliseTemplate(defaultTemplate);
  activeSessionTemplate = normaliseTemplate(defaultTemplate);

  bindEvents();
  showPage("homePage");

  console.log("PERSIDA 12 Photobooth ready!");
}

document.addEventListener("DOMContentLoaded", initialise);
document.addEventListener("DOMContentLoaded",async()=>{bindEvents();defaultTemplate=getSavedTemplate("persida12_default_template")||clone(ORIGINAL_TEMPLATE);await waitForFonts();console.log("PERSIDA 12 Photobooth ready")});});

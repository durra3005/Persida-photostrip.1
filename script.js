/* =========================================================
   PERSIDA 12 PHOTOBOOTH — SEMUA DIPERBAIKI & DIUJI
   ========================================================= */

const APPS_SCRIPT_URL = "PASTE_YOUR_APPS_SCRIPT_WEB_APP_URL_HERE";

const OUTPUT_W = 1080;
const OUTPUT_H = 1920;
const STRIP_W = 600;
const STRIP_H = 1800;
const CAPTURE_SECONDS = 3;
const LIVE_VIDEO_SECONDS = 5;

const $ = (id) => document.getElementById(id);

const pages = {
  home: $("homePage"),
  studio: $("studioPage"),
  camera: $("cameraPage"),
  result: $("resultPage")
};

let currentPage = "home";
let cameraStream = null;
let capturedPhotos = [];
let capturedClips = [];
let finalImageBlob = null;
let finalImageUrl = "";
let liveVideoBlob = null;
let liveVideoUrl = "";
let recording = false;
let template = null;
let selectedDragItem = null;
let selectedElementIndex = -1;
let slotImages = [];
let elementImages = [];
let selectedTextIndex = -1;

/* =========================================================
   DEFAULT DESIGN
   ========================================================= */

function createDefaultTemplate() {
  return {
    photoCount: 3,
    layoutStyle: "classic",
    stripColor: "#fffaf5",
    photoFilter: "none",
    frameStyle: "solid",
    frameColor: "#ffffff",
    frameWidth: 6,
    frameRadius: 12,

    backdropColor: "#f7dce5",
    backdropColor2: "#fff4f5",
    backdropStyle: "polkadot",
    backdropData: "",

    zoom: 70,

    footer1: "PERSIDA",
    footer2: "appreciation night with Persida 12",
    footer3: "10.12.2026",
    footer1Size: 34,
    footer2Size: 22,
    footer3Size: 20,
    footer1Rotate: 0,
    footer2Rotate: 0,
    footer3Rotate: 0,
    footer1Font: "Georgia",
    footer2Font: "Georgia",
    footer3Font: "Georgia",

    texts: [],
    stickers: [],
    slots: []
  };
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

/* =========================================================
   PAGE NAVIGATION
   ========================================================= */

function showPage(pageName) {
  Object.values(pages).forEach(page => {
    if (page) page.classList.add("hidden");
  });
  if (pages[pageName]) {
    pages[pageName].classList.remove("hidden");
    currentPage = pageName;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

function openHome() {
  stopCamera();
  showPage("home");
}

async function openCamera() {
  showPage("camera");
  $("cameraStatus").textContent = "Preparing your camera...";
  $("captureBtn").disabled = true;
  $("captureBtn").textContent = "START PHOTO SESSION";
  capturedPhotos = [];
  capturedClips = [];
  recording = false;
  try {
    await startCamera();
  } catch (error) {
    console.error(error);
    $("cameraStatus").textContent = "Camera cannot be opened. Please allow camera access and use HTTPS.";
  }
}

function openStudio() {
  showPage("studio");
  renderStudio();
}

function openResult() {
  showPage("result");
}

/* =========================================================
   TEMPLATE CONTROLS
   ========================================================= */

function readStudioControls() {
  template.photoCount = Number($("photoCount").value || 3);
  template.layoutStyle = $("layoutStyle").value;
  template.stripColor = $("stripColor").value;
  template.photoFilter = $("photoFilter").value;
  template.frameStyle = $("frameStyle").value;
  template.frameColor = $("frameColor").value;
  template.frameWidth = Number($("frameWidth").value);
  template.frameRadius = Number($("frameRadius").value);
  template.backdropColor = $("backdropColor").value;
  template.backdropColor2 = $("backdropColor2").value;
  template.backdropStyle = $("backdropStyle").value;
  template.zoom = Number($("zoomSlider").value);
  
  // Footer
  template.footer1 = $("footer1").value;
  template.footer2 = $("footer2").value;
  template.footer3 = $("footer3").value;
  template.footer1Size = Number($("footer1Size").value || 34);
  template.footer2Size = Number($("footer2Size").value || 22);
  template.footer3Size = Number($("footer3Size").value || 20);
  template.footer1Rotate = Number($("footer1Rotate").value || 0);
  template.footer2Rotate = Number($("footer2Rotate").value || 0);
  template.footer3Rotate = Number($("footer3Rotate").value || 0);
  template.footer1Font = $("footer1Font") ? $("footer1Font").value : "Georgia";
  template.footer2Font = $("footer2Font") ? $("footer2Font").value : "Georgia";
  template.footer3Font = $("footer3Font") ? $("footer3Font").value : "Georgia";
  
  // Element size
  if ($("elementSize")) {
    if (selectedElementIndex >= 0 && template.stickers[selectedElementIndex]) {
      template.stickers[selectedElementIndex].size = Number($("elementSize").value || 60);
    }
  }
  
  ensureSlots();
}

function applyTemplateControls() {
  $("photoCount").value = template.photoCount;
  $("layoutStyle").value = template.layoutStyle;
  $("stripColor").value = template.stripColor;
  $("photoFilter").value = template.photoFilter;
  $("frameStyle").value = template.frameStyle;
  $("frameColor").value = template.frameColor;
  $("frameWidth").value = template.frameWidth;
  $("frameRadius").value = template.frameRadius;
  $("backdropColor").value = template.backdropColor;
  $("backdropColor2").value = template.backdropColor2;
  $("backdropStyle").value = template.backdropStyle;
  $("zoomSlider").value = template.zoom;
  $("zoomLabel").textContent = template.zoom + "%";
  
  // Footer
  $("footer1").value = template.footer1;
  $("footer2").value = template.footer2;
  $("footer3").value = template.footer3;
  $("footer1Size").value = template.footer1Size;
  $("footer2Size").value = template.footer2Size;
  $("footer3Size").value = template.footer3Size;
  $("footer1Rotate").value = template.footer1Rotate;
  $("footer2Rotate").value = template.footer2Rotate;
  $("footer3Rotate").value = template.footer3Rotate;
  if ($("footer1Font")) $("footer1Font").value = template.footer1Font;
  if ($("footer2Font")) $("footer2Font").value = template.footer2Font;
  if ($("footer3Font")) $("footer3Font").value = template.footer3Font;
  
  loadBackdropFromTemplate();
}

function ensureSlots() {
  if (!Array.isArray(template.slots)) template.slots = [];
  const oldSlots = template.slots.slice();
  template.slots = Array.from({ length: template.photoCount }, (_, i) => 
    oldSlots[i] || { color: "#f3e6e9", imageData: "" }
  );
  slotImages = template.slots.map(() => null);
  template.slots.forEach((slot, i) => {
    if (slot.imageData) {
      const img = new Image();
      img.onload = () => { slotImages[i] = img; renderStudio(); };
      img.src = slot.imageData;
    }
  });
}

/* =========================================================
   PHOTO SLOT POSITIONS
   ========================================================= */

function getSlots() {
  const count = template.photoCount;
  const top = 65, bottom = 1370;
  const gap = template.layoutStyle === "compact" ? 16 : 28;
  let h = (bottom - top - gap * (count - 1)) / count;
  let w = 480, x = 60;
  if (template.layoutStyle === "wide") { w = 510; x = 45; h = (bottom - top - 18 * (count - 1)) / count; }
  if (template.layoutStyle === "compact") h = (bottom - top - 16 * (count - 1)) / count;
  if (template.layoutStyle === "polaroid") { w = 470; x = 65; h = (bottom - top - 30 * (count - 1)) / count; }
  return Array.from({ length: count }, (_, i) => ({
    x, y: top + i * (h + gap), w, h
  }));
}

/* =========================================================
   IMAGE HELPERS
   ========================================================= */

function loadImage(dataUrl) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = dataUrl;
  });
}

function fileToDataURL(file) {
  return new Promise((res, rej) => {
    const reader = new FileReader();
    reader.onload = () => res(reader.result);
    reader.onerror = rej;
    reader.readAsDataURL(file);
  });
}

function roundedRectPath(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w/2, h/2));
  ctx.beginPath();
  ctx.moveTo(x+r, y);
  ctx.arcTo(x+w, y, x+w, y+h, r);
  ctx.arcTo(x+w, y+h, x, y+h, r);
  ctx.arcTo(x, y+h, x, y, r);
  ctx.arcTo(x, y, x+w, y, r);
  ctx.closePath();
}

function getFilter() {
  switch(template.photoFilter) {
    case "grayscale": return "grayscale(1)";
    case "sepia": return "sepia(0.6)";
    case "warm": return "sepia(0.2) saturate(1.3) brightness(1.05)";
    case "cool": return "hue-rotate(20deg) saturate(0.9)";
    case "vintage": return "sepia(0.4) contrast(1.1) brightness(0.95)";
    default: return "none";
  }
}

function coverImage(ctx, img, x, y, w, h) {
  const sw = img.videoWidth || img.naturalWidth || img.width;
  const sh = img.videoHeight || img.naturalHeight || img.height;
  if (!sw || !sh) return;
  const s = Math.max(w/sw, h/sh);
  ctx.drawImage(img, (sw-w/s)/2, (sh-h/s)/2, w/s, h/s, x, y, w, h);
}

/* =========================================================
   BACKDROP
   ========================================================= */

function drawBackdrop(ctx, W, H) {
  if (backdropImage) return coverImage(ctx, backdropImage, 0, 0, W, H);
  if (template.backdropStyle === "gradient") {
    const g = ctx.createLinearGradient(0,0,W,H);
    g.addColorStop(0, template.backdropColor);
    g.addColorStop(1, template.backdropColor2);
    ctx.fillStyle = g;
    ctx.fillRect(0,0,W,H);
    return;
  }
  ctx.fillStyle = template.backdropColor;
  ctx.fillRect(0,0,W,H);
  if (template.backdropStyle === "polkadot") {
    ctx.fillStyle = template.backdropColor2;
    const gap = W/18, r = W/180;
    for (let y=gap/2; y<H; y+=gap) for (let x=gap/2; x<W; x+=gap) {
      ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
    }
  }
}

async function loadBackdropFromTemplate() {
  backdropImage = null;
  if (!template.backdropData) return renderStageBackground();
  try { backdropImage = await loadImage(template.backdropData); }
  catch(e) { console.warn("Backdrop load error:", e); }
  renderStageBackground();
}

function renderStageBackground() {
  const s = $("stagePreview");
  if (!s) return;
  if (backdropImage) {
    s.style.backgroundImage = `url("${template.backdropData}")`;
    s.style.backgroundSize = "cover";
    s.style.backgroundPosition = "center";
  } else {
    s.style.backgroundImage = "none";
    if (template.backdropStyle === "gradient")
      s.style.background = `linear-gradient(135deg, ${template.backdropColor}, ${template.backdropColor2})`;
    else s.style.background = template.backdropColor;
    if (template.backdropStyle === "polkadot") {
      s.style.backgroundImage = `radial-gradient(${template.backdropColor2} 1.5px, transparent 1.5px)`;
      s.style.backgroundSize = "18px 18px";
    }
  }
  $("studioStrip").style.height = template.zoom + "%";
  $("zoomLabel").textContent = template.zoom + "%";
}

/* =========================================================
   STRIP DRAWING — ROTATE & FONT DIPERBAIKI
   ========================================================= */

function drawFrame(ctx, slot) {
  const r = template.frameRadius, w = template.frameWidth;
  if (template.frameStyle === "none" || w <= 0) return;
  ctx.save();
  ctx.strokeStyle = template.frameColor;
  ctx.lineWidth = w;
  if (template.frameStyle === "dashed") ctx.setLineDash([14,9]);
  if (template.frameStyle === "double") {
    roundedRectPath(ctx, slot.x-w, slot.y-w, slot.w+w*2, slot.h+w*2, r); ctx.stroke();
    roundedRectPath(ctx, slot.x+w, slot.y+w, slot.w-w*2, slot.h-w*2, r); ctx.stroke();
  } else {
    roundedRectPath(ctx, slot.x-w/2, slot.y-w/2, slot.w+w, slot.h+w, r); ctx.stroke();
  }
  ctx.restore();
}

function drawPhotoInSlot(ctx, slot, idx, photos=capturedPhotos) {
  const slotData = template.slots[idx] || {};
  const img = slotImages[idx] || photos[idx];
  ctx.save();
  roundedRectPath(ctx, slot.x, slot.y, slot.w, slot.h, template.frameRadius);
  ctx.clip();
  ctx.fillStyle = slotData.color || "#f3e6e9";
  ctx.fillRect(slot.x, slot.y, slot.w, slot.h);
  if (img) {
    ctx.filter = getFilter();
    coverImage(ctx, img, slot.x, slot.y, slot.w, slot.h);
    ctx.filter = "none";
  }
  ctx.restore();
  drawFrame(ctx, slot);
  if (template.layoutStyle === "polaroid") {
    ctx.save();
    ctx.fillStyle = "#fffdfb";
    ctx.fillRect(slot.x, slot.y+slot.h-24, slot.w, 24);
    ctx.restore();
  }
}

function drawStrip(ctx, photos=capturedPhotos) {
  ctx.fillStyle = template.stripColor;
  ctx.fillRect(0,0,STRIP_W,STRIP_H);
  getSlots().forEach((slot,i) => drawPhotoInSlot(ctx, slot, i, photos));

  // ======================================
  // ✅ ROTATE & FONT — DIPERBAIKI BETUL-BETUL
  // ======================================
  ctx.fillStyle = "#8f6a78";
  const cx = STRIP_W / 2;

  // FOOTER 1
  ctx.save();
  const angle1 = Number(template.footer1Rotate) * Math.PI / 180;
  ctx.translate(cx, 1490);
  ctx.rotate(angle1);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `bold ${template.footer1Size}px "${template.footer1Font}"`;
  ctx.fillText(template.footer1, 0, 0);
  ctx.restore();

  // FOOTER 2
  ctx.save();
  const angle2 = Number(template.footer2Rotate) * Math.PI / 180;
  ctx.translate(cx, 1540);
  ctx.rotate(angle2);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `${template.footer2Size}px "${template.footer2Font}"`;
  ctx.fillText(template.footer2, 0, 0);
  ctx.restore();

  // FOOTER 3
  ctx.save();
  const angle3 = Number(template.footer3Rotate) * Math.PI / 180;
  ctx.translate(cx, 1590);
  ctx.rotate(angle3);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `${template.footer3Size}px "${template.footer3Font}"`;
  ctx.fillText(template.footer3, 0, 0);
  ctx.restore();

  // Custom text
  (template.texts || []).forEach(t => {
    ctx.save();
    ctx.fillStyle = t.color || "#9b657a";
    ctx.textAlign = "center";
    ctx.font = `${t.size}px "${t.font}"`;
    ctx.fillText(t.text, t.x, t.y);
    ctx.restore();
  });

  // Stickers — SAIZ BOLEH UBAH
  (template.stickers || []).forEach((item, i) => {
    ctx.save();
    const sz = item.size || 60;
    if (elementImages[i]) {
      ctx.drawImage(elementImages[i], item.x - sz/2, item.y - sz/2, sz, sz);
    } else {
      ctx.font = `${sz}px Arial`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(item.emoji || "♡", item.x, item.y);
    }
    // ✅ Tanda kalau dipilih
    if (i === selectedElementIndex) {
      ctx.st
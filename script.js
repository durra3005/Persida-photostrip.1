/* =========================================================
   PERSIDA 12 PHOTOBOOTH — Footer Boleh Ubah Saiz & Putar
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
let dragOffset = { x: 0, y: 0 };
let backdropImage = null;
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
    $("cameraStatus").textContent =
      "Camera cannot be opened. Please allow camera access and use HTTPS.";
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

  template.footer1 = $("footer1").value;
  template.footer2 = $("footer2").value;
  template.footer3 = $("footer3").value;
  template.footer1Size = Number($("footer1Size").value || 34);
  template.footer2Size = Number($("footer2Size").value || 22);
  template.footer3Size = Number($("footer3Size").value || 20);
  template.footer1Rotate = Number($("footer1Rotate").value || 0);
  template.footer2Rotate = Number($("footer2Rotate").value || 0);
  template.footer3Rotate = Number($("footer3Rotate").value || 0);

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

  $("footer1").value = template.footer1;
  $("footer2").value = template.footer2;
  $("footer3").value = template.footer3;
  $("footer1Size").value = template.footer1Size;
  $("footer2Size").value = template.footer2Size;
  $("footer3Size").value = template.footer3Size;
  $("footer1Rotate").value = template.footer1Rotate;
  $("footer2Rotate").value = template.footer2Rotate;
  $("footer3Rotate").value = template.footer3Rotate;

  loadBackdropFromTemplate();
}

function ensureSlots() {
  if (!Array.isArray(template.slots)) template.slots = [];

  const oldSlots = template.slots.slice();

  template.slots = Array.from(
    { length: template.photoCount },
    (_, index) => {
      return oldSlots[index] || {
        color: "#f3e6e9",
        imageData: ""
      };
    }
  );

  slotImages = template.slots.map(slot => null);

  template.slots.forEach((slot, index) => {
    if (slot.imageData) {
      const image = new Image();
      image.onload = () => {
        slotImages[index] = image;
        renderStudio();
      };
      image.src = slot.imageData;
    }
  });
}

/* =========================================================
   PHOTO SLOT POSITIONS
   ========================================================= */

function getSlots() {
  const count = template.photoCount;
  const top = 65;
  const bottom = 1370;
  const gap = template.layoutStyle === "compact" ? 16 : 28;

  let height = (bottom - top - gap * (count - 1)) / count;
  let width = 480;
  let x = 60;

  if (template.layoutStyle === "wide") {
    width = 510;
    x = 45;
    height = (bottom - top - 18 * (count - 1)) / count;
  }

  if (template.layoutStyle === "compact") {
    height = (bottom - top - 16 * (count - 1)) / count;
  }

  if (template.layoutStyle === "polaroid") {
    width = 470;
    x = 65;
    height = (bottom - top - 30 * (count - 1)) / count;
  }

  return Array.from({ length: count }, (_, index) => ({
    x,
    y: top + index * (height + gap),
    w: width,
    h: height
  }));
}

/* =========================================================
   IMAGE HELPERS
   ========================================================= */

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = dataUrl;
  });
}

function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function roundedRectPath(ctx, x, y, w, h, radius) {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));

  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function getFilter() {
  switch (template.photoFilter) {
    case "grayscale": return "grayscale(1)";
    case "sepia": return "sepia(0.6)";
    case "warm": return "sepia(0.2) saturate(1.3) brightness(1.05)";
    case "cool": return "hue-rotate(20deg) saturate(0.9)";
    case "vintage": return "sepia(0.4) contrast(1.1) brightness(0.95)";
    default: return "none";
  }
}

function coverImage(ctx, image, x, y, w, h) {
  const sourceWidth =
    image.videoWidth || image.naturalWidth || image.width;

  const sourceHeight =
    image.videoHeight || image.naturalHeight || image.height;

  if (!sourceWidth || !sourceHeight) {
    console.warn("Image dimensions not ready.");
    return;
  }

  const scale = Math.max(
    w / sourceWidth,
    h / sourceHeight
  );

  const sw = w / scale;
  const sh = h / scale;
  const sx = (sourceWidth - sw) / 2;
  const sy = (sourceHeight - sh) / 2;

  ctx.drawImage(
    image,
    sx, sy, sw, sh,
    x, y, w, h
  );
}

/* =========================================================
   BACKDROP DRAWING
   ========================================================= */

function drawBackdrop(ctx, width, height) {
  if (backdropImage) {
    coverImage(ctx, backdropImage, 0, 0, width, height);
    return;
  }

  if (template.backdropStyle === "gradient") {
    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, template.backdropColor);
    gradient.addColorStop(1, template.backdropColor2);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  ctx.fillStyle = template.backdropColor;
  ctx.fillRect(0, 0, width, height);

  if (template.backdropStyle === "polkadot") {
    ctx.fillStyle = template.backdropColor2;

    const dotGap = width / 18;
    const dotRadius = width / 180;

    for (let y = dotGap / 2; y < height; y += dotGap) {
      for (let x = dotGap / 2; x < width; x += dotGap) {
        ctx.beginPath();
        ctx.arc(x, y, dotRadius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

async function loadBackdropFromTemplate() {
  backdropImage = null;

  if (!template.backdropData) {
    renderStageBackground();
    return;
  }

  try {
    backdropImage = await loadImage(template.backdropData);
  } catch (error) {
    console.warn("Backdrop image could not be loaded.", error);
  }

  renderStageBackground();
}

function renderStageBackground() {
  const stage = $("stagePreview");
  if (!stage) return;

  if (backdropImage) {
    stage.style.backgroundImage = `url("${template.backdropData}")`;
    stage.style.backgroundSize = "cover";
    stage.style.backgroundPosition = "center";
  } else {
    stage.style.backgroundImage = "none";

    if (template.backdropStyle === "gradient") {
      stage.style.background =
        `linear-gradient(135deg, ${template.backdropColor}, ${template.backdropColor2})`;
    } else {
      stage.style.background = template.backdropColor;
    }

    if (template.backdropStyle === "polkadot") {
      stage.style.backgroundImage =
        `radial-gradient(${template.backdropColor2} 1.5px, transparent 1.5px)`;
      stage.style.backgroundSize = "18px 18px";
    }
  }

  const strip = $("studioStrip");
  strip.style.height = template.zoom + "%";
  $("zoomLabel").textContent = template.zoom + "%";
}

/* =========================================================
   STRIP DRAWING
   ========================================================= */

function drawFrame(ctx, slot) {
  const radius = template.frameRadius;
  const width = template.frameWidth;

  if (template.frameStyle === "none" || width <= 0) return;

  ctx.save();
  ctx.strokeStyle = template.frameColor;
  ctx.lineWidth = width;

  if (template.frameStyle === "dashed") {
    ctx.setLineDash([14, 9]);
  }

  if (template.frameStyle === "double") {
    roundedRectPath(
      ctx,
      slot.x - width,
      slot.y - width,
      slot.w + width * 2,
      slot.h + width * 2,
      radius
    );
    ctx.stroke();

    roundedRectPath(
      ctx,
      slot.x + width,
      slot.y + width,
      slot.w - width * 2,
      slot.h - width * 2,
      radius
    );
    ctx.stroke();
  } else {
    roundedRectPath(
      ctx,
      slot.x - width / 2,
      slot.y - width / 2,
      slot.w + width,
      slot.h + width,
      radius
    );
    ctx.stroke();
  }

  ctx.restore();
}

function drawPhotoInSlot(ctx, slot, index, sourcePhotos = capturedPhotos) {
  const slotData = template.slots[index] || {};
  const uploadedImage = slotImages[index];

  ctx.save();

  roundedRectPath(ctx, slot.x, slot.y, slot.w, slot.h, template.frameRadius);
  ctx.clip();

  ctx.fillStyle = slotData.color || "#f3e6e9";
  ctx.fillRect(slot.x, slot.y, slot.w, slot.h);

  let photo = uploadedImage;

  if (!photo && sourcePhotos[index]) {
    photo = sourcePhotos[index];
  }

  if (photo) {
    ctx.filter = getFilter();
    coverImage(ctx, photo, slot.x, slot.y, slot.w, slot.h);
    ctx.filter = "none";
  }

  ctx.restore();
  drawFrame(ctx, slot);

  if (template.layoutStyle === "polaroid") {
    ctx.save();
    ctx.fillStyle = "#fffdfb";
    ctx.fillRect(slot.x, slot.y + slot.h - 24, slot.w, 24);
    ctx.restore();
  }
}

function drawStrip(ctx, sourcePhotos = capturedPhotos) {
  ctx.fillStyle = template.stripColor;
  ctx.fillRect(0, 0, STRIP_W, STRIP_H);

  const slots = getSlots();

  slots.forEach((slot, index) => {
    drawPhotoInSlot(ctx, slot, index, sourcePhotos);
  });

  // Footer — Boleh Ubah Saiz & Putar
  ctx.save();
  ctx.textAlign = "center";
  ctx.fillStyle = "#8f6a78";

  // FOOTER 1
  ctx.save();
  ctx.translate(STRIP_W / 2, 1490);
  ctx.rotate((template.footer1Rotate || 0) * Math.PI / 180);
  ctx.font = `bold ${template.footer1Size || 34}px Georgia`;
  ctx.fillText(template.footer1 || "PERSIDA", 0, 0);
  ctx.restore();

  // FOOTER 2
  ctx.save();
  ctx.translate(STRIP_W / 2, 1540);
  ctx.rotate((template.footer2Rotate || 0) * Math.PI / 180);
  ctx.font = `${template.footer2Size || 22}px Georgia`;
  ctx.fillText(template.footer2 || "", 0, 0);
  ctx.restore();

  // FOOTER 3
  ctx.save();
  ctx.translate(STRIP_W / 2, 1590);
  ctx.rotate((template.footer3Rotate || 0) * Math.PI / 180);
  ctx.font = `${template.footer3Size || 20}px Georgia`;
  ctx.fillText(template.footer3 || "", 0, 0);
  ctx.restore();

  ctx.restore();

  // Custom text
  (template.texts || []).forEach(item => {
    ctx.save();
    ctx.fillStyle = item.color || "#9b657a";
    ctx.textAlign = "center";
    ctx.font = `${item.size || 42}px "${item.font || "Georgia"}"`;
    ctx.fillText(item.text, item.x, item.y);
    ctx.restore();
  });

  // Stickers / decorations
  (template.stickers || []).forEach((item, index) => {
    ctx.save();

    if (elementImages[index]) {
      ctx.drawImage(
        elementImages[index],
        item.x - item.size / 2,
        item.y - item.size / 2,
        item.size,
        item.size
      );
    } else {
      ctx.font = `${item.size || 48}px Arial`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(item.emoji || "♡", item.x, item.y);
    }

    ctx.rest
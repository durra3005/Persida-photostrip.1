/* =========================================================
   PERSIDA 12 PHOTOBOOTH
   Matched to the supplied index.html
   ========================================================= */

/* ---------- CONFIGURATION ---------- */

// Masukkan URL Google Apps Script Web App awak di sini.
// QR upload tidak akan berfungsi sehingga URL backend sebenar dimasukkan.
const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbw_PNWW6mXJ62RNzgWoM-MYeUh3XQWIHhdQNp8cFgXU7T9sIn07WGb0Zlg9Kq6Y_-ieKg/exec";

const OUTPUT_W = 1080;
const OUTPUT_H = 1920;
const STRIP_W = 600;
const STRIP_H = 1800;
const CAPTURE_SECONDS = 3;
const LIVE_VIDEO_SECONDS = 10;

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
let activeHandle = null;
let resizeStart = { x: 0, y: 0, startSize: 0 };
let rotateStart = { x: 0, y: 0, cx: 0, cy: 0 };
let animationRunning = false;
let animationFrameId = null;
let videoRecorder = null;
let recordedChunks = [];

/* ---------- DEFAULT DESIGN ---------- */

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

    // ✅ Footer settings — asal awak
    footer1: "PERSIDA",
    footer1Size: 34,
    footer1Rotate: 0,
    footer1Font: "Georgia",
    footer1Color: "#8f6a78",

    footer2: "appreciation night with Persida 12",
    footer2Size: 22,
    footer2Rotate: 0,
    footer2Font: "Georgia",
    footer2Color: "#8f6a78",

    footer3: "10.12.2026",
    footer3Size: 20,
    footer3Rotate: 0,
    footer3Font: "Georgia",
    footer3Color: "#8f6a78",

    texts: [],
    
    // ✅ KEDUDUKAN ELEMEN KEKAL DI SINI
    stickers: [
      // Rama-rama atas kanan
      { name: "butterfly1", x: 520, y: 130, size: 45, rotate: 0 },
      // Rama-rama tengah kanan
      { name: "butterfly2", x: 530, y: 580, size: 40, rotate: 0 },
      // Bunga lili kiri
      { name: "lily", x: 160, y: 900, size: 90, rotate: 0 },
      // Rama-rama bawah kiri
      { name: "butterfly3", x: 220, y: 1870, size: 55, rotate: 0 },
      // Bunga kanan
      { name: "flower", x: 580, y: 1000, size: 160, rotate: 0 },
      // Rumput bawah
      { name: "grass", x: 400, y: 2000, size: 700, rotate: 0 }
    ],
    
    slots: []
  };
}

/* ---------- PAGE NAVIGATION ---------- */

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

/* ---------- TEMPLATE CONTROLS ---------- */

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

  // ✅ Footer 1
  template.footer1 = $("footer1").value;
  template.footer1Size = Number($("footer1Size").value) || 34;
  template.footer1Rotate = Number($("footer1Rotate").value) || 0;
  template.footer1Font = $("footer1Font").value;
  if ($("footer1Color")) template.footer1Color = $("footer1Color").value;

  // ✅ Footer 2
  template.footer2 = $("footer2").value;
  template.footer2Size = Number($("footer2Size").value) || 22;
  template.footer2Rotate = Number($("footer2Rotate").value) || 0;
  template.footer2Font = $("footer2Font").value;
  if ($("footer2Color")) template.footer2Color = $("footer2Color").value;

  // ✅ Footer 3
  template.footer3 = $("footer3").value;
  template.footer3Size = Number($("footer3Size").value) || 20;
  template.footer3Rotate = Number($("footer3Rotate").value) || 0;
  template.footer3Font = $("footer3Font").value;
  if ($("footer3Color")) template.footer3Color = $("footer3Color").value;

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

  // ✅ Footer 1
  $("footer1").value = template.footer1;
  $("footer1Size").value = template.footer1Size;
  $("footer1Rotate").value = template.footer1Rotate;
  $("footer1RotateVal").textContent = template.footer1Rotate + "°";
  $("footer1Font").value = template.footer1Font;
  if ($("footer1Color")) $("footer1Color").value = template.footer1Color;

  // ✅ Footer 2
  $("footer2").value = template.footer2;
  $("footer2Size").value = template.footer2Size;
  $("footer2Rotate").value = template.footer2Rotate;
  $("footer2RotateVal").textContent = template.footer2Rotate + "°";
  $("footer2Font").value = template.footer2Font;
  if ($("footer2Color")) $("footer2Color").value = template.footer2Color;

  // ✅ Footer 3
  $("footer3").value = template.footer3;
  $("footer3Size").value = template.footer3Size;
  $("footer3Rotate").value = template.footer3Rotate;
  $("footer3RotateVal").textContent = template.footer3Rotate + "°";
  $("footer3Font").value = template.footer3Font;
  if ($("footer3Color")) $("footer3Color").value = template.footer3Color;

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

/* ---------- PHOTO SLOT POSITIONS ---------- */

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

/* ---------- IMAGE HELPERS ---------- */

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

function coverImage(ctx, image, x, y, w, h) {
  const sourceWidth =
    image.videoWidth || image.naturalWidth || image.width;
  const sourceHeight =
    image.videoHeight || image.naturalHeight || image.height;

  if (!sourceWidth || !sourceHeight) return;

  const scaleX = w / sourceWidth;
  const scaleY = h / sourceHeight;
  const scale = Math.max(scaleX, scaleY); // ✅ Penuhkan frame

  const dw = sourceWidth * scale;
  const dh = sourceHeight * scale;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;

  ctx.drawImage(image, dx, dy, dw, dh);
}

/* ---------- BACKDROP DRAWING ---------- */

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

/* ---------- STRIP DRAWING ---------- */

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

  const centerX = STRIP_W / 2;

  // === FOOTER 1 ===
  ctx.save();
  ctx.fillStyle = template.footer1Color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.translate(centerX, 1490);
  ctx.rotate(template.footer1Rotate * Math.PI / 180);
  ctx.font = `bold ${template.footer1Size}px "${template.footer1Font}"`;
  ctx.fillText(template.footer1, 0, 0);
  ctx.restore();

  // === FOOTER 2 ===
  ctx.save();
  ctx.fillStyle = template.footer2Color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.translate(centerX, 1540);
  ctx.rotate(template.footer2Rotate * Math.PI / 180);
  ctx.font = `${template.footer2Size}px "${template.footer2Font}"`;
  ctx.fillText(template.footer2, 0, 0);
  ctx.restore();

  // === FOOTER 3 ===
  ctx.save();
  ctx.fillStyle = template.footer3Color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.translate(centerX, 1590);
  ctx.rotate(template.footer3Rotate * Math.PI / 180);
  ctx.font = `${template.footer3Size}px "${template.footer3Font}"`;
  ctx.fillText(template.footer3, 0, 0);
  ctx.restore();

  // === TEKS YANG DITAMBAH PENGGUNA ===
  template.texts.forEach(item => {
    ctx.save();
    ctx.fillStyle = item.color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.translate(item.x, item.y);
    ctx.rotate((item.rotate || 0) * Math.PI / 180);
    ctx.font = `${item.size}px "${item.font}"`;
    ctx.fillText(item.text, 0, 0);
    ctx.restore();
  });

  // === ELEMEN / STICKER ===
  template.stickers.forEach((item, index) => {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate((item.rotate || 0) * Math.PI / 180);
    if (elementImages[index]) {
      const s = item.size || 100;
      ctx.drawImage(elementImages[index], -s/2, -s/2, s, s);
    } else if (item.emoji) {
      ctx.font = `${item.size}px Arial`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(item.emoji, 0, 0);
    }
    ctx.restore();
  });
}

function drawFooterAndExtras(ctx) {
  const centerX = STRIP_W / 2;

  // Footer 1
  ctx.save();
  ctx.fillStyle = template.footer1Color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.translate(centerX, 1490);
  ctx.rotate((template.footer1Rotate || 0) * Math.PI / 180);
  ctx.font = `bold ${template.footer1Size}px "${template.footer1Font}"`;
  ctx.fillText(template.footer1, 0, 0);
  ctx.restore();

  // Footer 2
  ctx.save();
  ctx.fillStyle = template.footer2Color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.translate(centerX, 1540);
  ctx.rotate((template.footer2Rotate || 0) * Math.PI / 180);
  ctx.font = `${template.footer2Size}px "${template.footer2Font}"`;
  ctx.fillText(template.footer2, 0, 0);
  ctx.restore();

  // Footer 3
  ctx.save();
  ctx.fillStyle = template.footer3Color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.translate(centerX, 1590);
  ctx.rotate((template.footer3Rotate || 0) * Math.PI / 180);
  ctx.font = `${template.footer3Size}px "${template.footer3Font}"`;
  ctx.fillText(template.footer3, 0, 0);
  ctx.restore();

  // Teks tambahan pengguna
  template.texts.forEach(item => {
    ctx.save();
    ctx.fillStyle = item.color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.translate(item.x, item.y);
    ctx.rotate((item.rotate || 0) * Math.PI / 180);
    ctx.font = `${item.size}px "${item.font}"`;
    ctx.fillText(item.text, 0, 0);
    ctx.restore();
  });

  // Elemen / Sticker
  template.stickers.forEach((item, index) => {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate((item.rotate || 0) * Math.PI / 180);
    if (elementImages[index]) {
      const s = item.size || 100;
      ctx.drawImage(elementImages[index], -s/2, -s/2, s, s);
    } else if (item.emoji) {
      ctx.font = `${item.size}px Arial`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(item.emoji, 0, 0);
    }
    ctx.restore();
  });
}

/* ---------- STUDIO PREVIEW ---------- */

function renderStudio() {
  if (!template) return;

  readStudioControls();
  renderStageBackground();

  const canvas = $("studioStrip");
  const ctx = canvas.getContext("2d");

  ctx.clearRect(0, 0, STRIP_W, STRIP_H);
  drawStrip(ctx, capturedPhotos);

  renderSlotEditors();
  renderTextEditors();
  renderElementEditors();
   drawHandles();
}

function renderSlotEditors() {
  const container = $("slotEditors");
  container.innerHTML = "";

  for (let i = 0; i < template.photoCount; i++) {
    const slot = template.slots[i];

    const editor = document.createElement("div");
    editor.className = "slot-editor";

    editor.innerHTML = `
      <strong>PHOTO FRAME ${i + 1}</strong>
      <div class="field">
        <label>UPLOAD PHOTO</label>
        <input type="file" accept="image/*" data-slot-upload="${i}">
      </div>
      <div class="field">
        <label>FRAME BACKGROUND COLOUR</label>
        <input type="color" value="${slot.color || "#f3e6e9"}"
          data-slot-color="${i}">
      </div>
      <button type="button" class="small-btn" data-slot-remove="${i}">
        REMOVE UPLOADED PHOTO
      </button>
    `;

    container.appendChild(editor);
  }

  container.querySelectorAll("[data-slot-upload]").forEach(input => {
    input.addEventListener("change", async event => {
      const index = Number(event.target.dataset.slotUpload);
      const file = event.target.files[0];
      if (!file) return;

      try {
        const data = await fileToDataURL(file);
        template.slots[index].imageData = data;
        slotImages[index] = await loadImage(data);
        renderStudio();
      } catch (error) {
        alert("Unable to load this photo.");
      }
    });
  });

  container.querySelectorAll("[data-slot-color]").forEach(input => {
    input.addEventListener("input", event => {
      const index = Number(event.target.dataset.slotColor);
      template.slots[index].color = event.target.value;
      renderStudio();
    });
  });

  container.querySelectorAll("[data-slot-remove]").forEach(button => {
    button.addEventListener("click", () => {
      const index = Number(button.dataset.slotRemove);
      template.slots[index].imageData = "";
      slotImages[index] = null;
      renderStudio();
    });
  });
}


function renderTextEditors() {
  const container = $("textEditors");
  container.innerHTML = "";

  template.texts.forEach((item, index) => {
    const row = document.createElement("div");
    row.className = "slot-editor";

    row.innerHTML = `
      <strong>TEXT ${index + 1}: ${escapeHTML(item.text)}</strong>
      <div class="field">
        <button class="small-btn" type="button"
          data-edit-text="${index}">
          EDIT TEXT
        </button>
        <button class="small-btn" type="button"
          data-delete-text="${index}">
          DELETE TEXT
        </button>
      </div>
    `;

    container.appendChild(row);
  });

  container.querySelectorAll("[data-edit-text]").forEach(button => {
    button.addEventListener("click", () => {
      const index = Number(button.dataset.editText);
      const item = template.texts[index];

      selectedTextIndex = index;

      $("newText").value = item.text;
      $("newFont").value = item.font;
      $("newSize").value = item.size;
      $("newColor").value = item.color;

      $("addTextBtn").textContent = "UPDATE TEXT";

      $("newText").scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
    });
  });

  container.querySelectorAll("[data-delete-text]").forEach(button => {
    button.addEventListener("click", () => {
      const index = Number(button.dataset.deleteText);

      template.texts.splice(index, 1);

      if (selectedTextIndex === index) {
        selectedTextIndex = -1;
        $("addTextBtn").textContent = "ADD TEXT TO STRIP";
      } else if (selectedTextIndex > index) {
        selectedTextIndex--;
      }

      renderStudio();
    });
  });
}


function renderElementEditors() {
  const container = $("elementEditors");
  container.innerHTML = "";

  template.stickers.forEach((item, index) => {
    const row = document.createElement("div");
    row.className = "slot-editor";

    row.innerHTML = `
      <strong>ELEMENT ${index + 1}: ${escapeHTML(item.emoji || "Uploaded image")}</strong>
      <button class="small-btn" type="button" data-delete-element="${index}">
        DELETE ELEMENT
      </button>
    `;

    container.appendChild(row);
  });

  container.querySelectorAll("[data-delete-element]").forEach(button => {
    button.addEventListener("click", () => {
      const index = Number(button.dataset.deleteElement);
      template.stickers.splice(index, 1);
      elementImages.splice(index, 1);
      renderStudio();
    });
  });
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

/* ---------- STUDIO INTERACTIONS ---------- */

function bindStudioControls() {
  const controlIds = [
    "photoCount", "layoutStyle", "stripColor", "photoFilter",
    "frameStyle", "frameColor", "frameWidth", "frameRadius",
    "backdropColor", "backdropColor2", "backdropStyle",
    "footer1", "footer1Size", "footer1Font", "footer1Color",
    "footer2", "footer2Size", "footer2Font", "footer2Color",
    "footer3", "footer3Size", "footer3Font", "footer3Color"
  ];

  controlIds.forEach(id => {
    const el = $(id);
    if (!el) return;
    el.addEventListener("input", () => {
      readStudioControls();
      renderStudio();
    });
    el.addEventListener("change", () => {
      readStudioControls();
      renderStudio();
    });
  });

  // ✅ Rotate sliders — update value display
  const rotateIds = ["footer1Rotate", "footer2Rotate", "footer3Rotate"];
  rotateIds.forEach(id => {
    const el = $(id);
    if (!el) return;
    el.addEventListener("input", () => {
      $(id + "Val").textContent = el.value + "°";
      readStudioControls();
         });
  });

  $("zoomSlider").addEventListener("input", () => {
    template.zoom = Number($("zoomSlider").value);
    renderStageBackground();
  });

  $("backdropUpload").addEventListener("change", async event => {
    const file = event.target.files[0];
    if (!file) return;

    try {
      template.backdropData = await fileToDataURL(file);
      await loadBackdropFromTemplate();
      renderStudio();
         event.target.value = ""; 
    } catch (error) {
      alert("Unable to load backdrop image.");
    }
  });

  $("removeBackdropBtn").addEventListener("click", () => {
    template.backdropData = "";
    backdropImage = null;
    $("backdropUpload").value = "";
    renderStageBackground();
    renderStudio();
  });

  $("addTextBtn").addEventListener("click", () => {
    const text = $("newText").value.trim();
    if (!text) {
      alert("Please enter your text first.");
      return;
    }

    template.texts.push({
      text,
      font: $("newFont").value,
      size: Number($("newSize").value) || 42,
      color: $("newColor").value,
      x: STRIP_W / 2,
      y: 1660 + template.texts.length * 45,
      rotate: 0
    });

    $("newText").value = "";
    renderStudio();
  });

  $("addStickerBtn").addEventListener("click", () => {
    template.stickers.push({
      emoji: $("stickerChoice").value,
      x: 500,
      y: 1680 - template.stickers.length * 60,
      size: 48,
      rotate: 0
    });

    elementImages.push(null);
    renderStudio();
  });

  $("elementUpload").addEventListener("change", async event => {
  const files = event.target.files;
  if (!files || files.length === 0) return;

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    
    try {
      const data = await fileToDataURL(file);
      const image = await loadImage(data);

      template.stickers.push({
        emoji: "",
        imageData: data,
        x: STRIP_W / 2 + (i % 2 === 0 ? -30 : 30),
        y: 1550 + Math.floor(i / 2) * 110,
        size: 100,
        rotate: 0
      });

      elementImages.push(image);
    } catch (error) {
      alert("Unable to load: " + file.name);
    }
  }

  renderStudio();
  event.target.value = "";
});

  $("refreshPreviewBtn").addEventListener("click", () => {
    readStudioControls();
    renderStudio();
  });

  $("useSessionBtn").addEventListener("click", () => {
    readStudioControls();
    saveSessionTemplate();
    alert("Design saved for the next photo session.");
  });

  $("saveDefaultBtn").addEventListener("click", () => {
    readStudioControls();

    try {
      localStorage.setItem(
        "persida12_default_template",
        JSON.stringify(template)
      );
      alert("Default design saved on this device.");
    } catch (error) {
      alert("Unable to save. The design or uploaded images may be too large.");
    }
  });

  // Drag text and decorations on the strip preview
  $("studioStrip").addEventListener("pointerdown", startDrag);
  $("studioStrip").addEventListener("pointermove", moveDrag);
  $("studioStrip").addEventListener("pointerup", stopDrag);
  $("studioStrip").addEventListener("pointercancel", stopDrag);
}

// ✅ Had kawasan sekarang = SELURUH LEBAR TINGGI OUTPUT
const ELEM_MIN_SIZE = 20;
const ELEM_MAX_SIZE = 900;
const HANDLE_SIZE = 28;
const ROTATE_HANDLE_DISTANCE = 55;

// Saiz kawasan penuh — di mana elemen boleh bergerak
const EDIT_AREA_W = OUTPUT_W;   // 1080 — lebar penuh
const EDIT_AREA_H = OUTPUT_H;   // 1920 — tinggi penuh

function getItemBounds(item) {
  if (item.text !== undefined) {
    const w = Math.max(180, item.size * 4);
    const h = item.size * 1.5;
    return {
      x: item.x - w / 2 - 8,
      y: item.y - h / 2 - 8,
      w: w + 16,
      h: h + 16
    };
  } else {
    const s = item.size || 100;
    return {
      x: item.x - s / 2 - 8,
      y: item.y - s / 2 - 8,
      w: s + 16,
      h: s + 16
    };
  }
}

function drawHandles() {
  const canvas = $("studioStrip");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  const allItems = [
    ...template.stickers.map((s, i) => ({ type: "sticker", index: i, item: s })),
    ...template.texts.map((t, i) => ({ type: "text", index: i, item: t }))
  ];

  allItems.forEach(entry => {
    const b = getItemBounds(entry.item);

    ctx.save();
    ctx.strokeStyle = selectedDragItem === entry ? "#2563eb" : "#888888";
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.restore();

    ctx.fillStyle = "#2563eb";
    ctx.beginPath();
    ctx.arc(entry.item.x, entry.item.y, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#2563eb";
    ctx.fillRect(b.x + b.w - HANDLE_SIZE/2, b.y + b.h - HANDLE_SIZE/2, HANDLE_SIZE, HANDLE_SIZE);

    ctx.fillStyle = "#22c55e";
    ctx.beginPath();
    ctx.arc(b.x + b.w + ROTATE_HANDLE_DISTANCE, b.y + b.h/2, HANDLE_SIZE/2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(b.x + b.w + ROTATE_HANDLE_DISTANCE, b.y + b.h/2, 7, 0.5, Math.PI * 1.7);
    ctx.stroke();
  });
}

function startDrag(event) {
  const canvas = $("studioStrip");
  const rect = canvas.getBoundingClientRect();

  const x = (event.clientX - rect.left) * STRIP_W / rect.width;
  const y = (event.clientY - rect.top) * STRIP_H / rect.height;

  selectedDragItem = null;
  activeHandle = null;

  const allItems = [
    ...template.stickers.map((s, i) => ({ type: "sticker", index: i, item: s })),
    ...template.texts.map((t, i) => ({ type: "text", index: i, item: t }))
  ];

  for (const entry of allItems) {
    const b = getItemBounds(entry.item);

    const rotateHandleX = b.x + b.w + ROTATE_HANDLE_DISTANCE;
    const rotateHandleY = b.y + b.h / 2;
    if (Math.hypot(x - rotateHandleX, y - rotateHandleY) < HANDLE_SIZE) {
      activeHandle = "rotate";
      selectedDragItem = entry;
      rotateStart = {
        x, y,
        startAngle: entry.item.rotate || 0,
        cx: entry.item.x,
        cy: entry.item.y
      };
      canvas.setPointerCapture(event.pointerId);
      return;
    }

    const resizeHandleX = b.x + b.w;
    const resizeHandleY = b.y + b.h;
    if (Math.hypot(x - resizeHandleX, y - resizeHandleY) < HANDLE_SIZE * 1.2) {
      activeHandle = "resize";
      selectedDragItem = entry;
      resizeStart = {
        x, y,
        startSize: entry.item.size || 100,
        cx: entry.item.x,
        cy: entry.item.y
      };
      canvas.setPointerCapture(event.pointerId);
      return;
    }

    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      activeHandle = "move";
      selectedDragItem = entry;
      dragOffset = {
        x: x - entry.item.x,
        y: y - entry.item.y
      };
      canvas.setPointerCapture(event.pointerId);
      return;
    }
  }
}

function moveDrag(event) {
  if (!selectedDragItem) return;

  const canvas = $("studioStrip");
  const rect = canvas.getBoundingClientRect();

  const x = (event.clientX - rect.left) * STRIP_W / rect.width;
  const y = (event.clientY - rect.top) * STRIP_H / rect.height;

  const item = selectedDragItem.item;

  if (activeHandle === "move") {
    item.x = Math.max(10, Math.min(STRIP_W - 10, x - dragOffset.x));
    item.y = Math.max(10, Math.min(STRIP_H - 10, y - dragOffset.y));
  }
  else if (activeHandle === "resize" && item.size !== undefined) {
    const dx = x - resizeStart.cx;
    const dy = y - resizeStart.cy;
    const distance = Math.hypot(dx, dy);
    const baseDistance = resizeStart.startSize / 2;
    let newSize = (distance / baseDistance) * resizeStart.startSize;
    newSize = Math.max(ELEM_MIN_SIZE, Math.min(ELEM_MAX_SIZE, newSize));
    item.size = Math.round(newSize);
  }
  else if (activeHandle === "rotate") {
    const dx = x - rotateStart.cx;
    const dy = y - rotateStart.cy;
    item.rotate = Math.atan2(dy, dx) * 180 / Math.PI + 90;
  }

  renderStudio();
}

function stopDrag() {
  selectedDragItem = null;
  activeHandle = null;
}

/* ---------- SAVE SESSION DESIGN ---------- */

function saveSessionTemplate() {
  try {
    sessionStorage.setItem(
      "persida12_session_template",
      JSON.stringify(template)
    );
  } catch (error) {
    console.warn("Session design could not be saved.", error);
  }
}

function getSavedTemplate() {
  try {
    const session = sessionStorage.getItem("persida12_session_template");
    const saved = session || localStorage.getItem("persida12_default_template");

    if (saved) {
      return {
        ...createDefaultTemplate(),
        ...JSON.parse(saved)
      };
    }
  } catch (error) {
    console.warn("Saved template could not be loaded.", error);
  }

  return createDefaultTemplate();
}

/* ---------- CAMERA ---------- */


async function startCamera() {
  stopCamera();

  const video = $("cameraVideo");

  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Camera requires HTTPS or browser permission.");
  }

  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: "user",
        width: { ideal: 1280 },
        height: { ideal: 960 }
      }
    });

    video.setAttribute("autoplay", "");
    video.setAttribute("playsinline", "");
    video.muted = true;
    video.srcObject = cameraStream;

    await video.play();

    $("cameraStatus").textContent =
      "Camera ready. Press the button to begin.";

    $("captureBtn").disabled = false;

  } catch (error) {
    console.error("Camera error:", error);

    $("cameraStatus").textContent =
      "Camera error: " + error.name +
      ". Please allow camera access in Safari Settings.";

    $("captureBtn").disabled = true;
    throw error;
  }
}


function stopCamera() {
  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
  }

  const video = $("cameraVideo");
  if (video) video.srcObject = null;
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function showCountdown(number) {
  $("cameraCount").textContent = number;
}

async function countdown(seconds) {
  for (let count = seconds; count > 0; count--) {
    showCountdown(count);
    await wait(1000);
  }

  showCountdown("Smile!");
  await wait(350);
  showCountdown("");
}

/* ---------- CAPTURE STILL PHOTO ---------- */


async function captureStill() {
  const video = $("cameraVideo");

  if (!video || !cameraStream) {
    throw new Error("Camera stream is unavailable.");
  }

  if (video.readyState < 2) {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error("Camera frame timeout.")),
        5000
      );

      video.addEventListener("loadeddata", () => {
        clearTimeout(timeout);
        resolve();
      }, { once: true });
    });
  }

  const sourceWidth = video.videoWidth;
  const sourceHeight = video.videoHeight;

  if (!sourceWidth || !sourceHeight) {
    throw new Error("Camera frame is empty.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 810;

  const ctx = canvas.getContext("2d");

  // ❌ HAPUS: ctx.translate(canvas.width, 0);
  // ❌ HAPUS: ctx.scale(-1, 1);
  // Sekarang gambar TIDAK terbalik!

  const scale = Math.max(
    canvas.width / sourceWidth,
    canvas.height / sourceHeight
  );

  const sw = canvas.width / scale;
  const sh = canvas.height / scale;
  const sx = (sourceWidth - sw) / 2;
  const sy = (sourceHeight - sh) / 2;

  ctx.save();
ctx.translate(canvas.width, 0);
ctx.scale(-1, 1);
ctx.drawImage(
  video,
  sx, sy, sw, sh,
  0, 0, canvas.width, canvas.height
);
ctx.restore();

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(result => {
      if (result) resolve(result);
      else reject(new Error("Photo creation failed."));
    }, "image/jpeg", 0.92);
  });

  const url = URL.createObjectURL(blob);
  const image = new Image();

  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = reject;
    image.src = url;
  });

  URL.revokeObjectURL(url);
  return image;
}

/* ---------- RECORD A SHORT CLIP FOR EACH PHOTO ---------- */

function chooseRecorderMime() {
  if (!window.MediaRecorder) return "";

  const types = [
    "video/mp4",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm"
  ];

  return types.find(type => MediaRecorder.isTypeSupported(type)) || "";
}

async function recordShortClip(seconds) {
  if (!cameraStream || !window.MediaRecorder) return null;

  return new Promise(resolve => {
    let recorder;

    try {
      const mimeType = chooseRecorderMime();
      recorder = new MediaRecorder(
        cameraStream,
        mimeType ? { mimeType } : undefined
      );
    } catch (error) {
      console.warn("Clip recording is unavailable.", error);
      resolve(null);
      return;
    }

    const chunks = [];

    recorder.ondataavailable = event => {
      if (event.data && event.data.size > 0) {
        chunks.push(event.data);
      }
    };

    recorder.onerror = () => resolve(null);

    recorder.onstop = () => {
      if (!chunks.length) {
        resolve(null);
        return;
      }

      resolve(new Blob(chunks, {
        type: recorder.mimeType || "video/webm"
      }));
    };

    recorder.start();

    setTimeout(() => {
      if (recorder.state !== "inactive") recorder.stop();
    }, seconds * 1000);
  });
}

/* ---------- PHOTO SESSION ---------- */

async function startPhotoSession() {
  if (recording) return;

  if (!cameraStream) {
    alert("Camera is not ready. Please allow camera access.");
    return;
  }

  recording = true;
  capturedPhotos = [];
  capturedClips = [];

  const count = template.photoCount;
  $("captureBtn").disabled = true;

  try {
    for (let i = 0; i < count; i++) {
      $("cameraStatus").textContent =
        `Photo ${i + 1} of ${count} · Get ready!`;

      $("progressInner").style.width =
        `${(i / count) * 100}%`;

      await countdown(5);

      // Record a short moving clip around the capture moment.
      const clipPromise = recordShortClip(CAPTURE_SECONDS);
      await wait(250);

      const still = await captureStill();
      if (!still) throw new Error("Could not capture photo.");

      capturedPhotos.push(still);

      const clip = await clipPromise;
      capturedClips.push(clip);

      $("progressInner").style.width =
        `${((i + 1) / count) * 100}%`;

      await wait(500);
    }

    $("cameraStatus").textContent = "Preparing your memories...";
    stopCamera();

    await createFinalResults();
    openResult();
    } catch (error) {
    console.error(error);
    $("cameraStatus").textContent =
      "Error: " + error.message;
    $("captureBtn").disabled = false;
  } finally {
    recording = false;
    $("cameraCount").textContent = "";
  }
}

/* ---------- STATIC FINAL IMAGE ---------- */

async function canvasToBlob(canvas, type = "image/jpeg", quality = 0.94) {
  return new Promise(resolve => {
    canvas.toBlob(resolve, type, quality);
  });
}

// ✅ FUNGSI BARU: Lukis keseluruhan gambar akhir
function drawFinalComposition(ctx, photos) {
  drawBackdrop(ctx, OUTPUT_W, OUTPUT_H);
  
  const stripHeight = OUTPUT_H * (template.zoom / 100) * 0.95;
  const stripWidth = stripHeight / 3;
  const stripX = (OUTPUT_W - stripWidth) / 2;
  const stripY = (OUTPUT_H - stripHeight) / 2;

  const stripCanvas = document.createElement("canvas");
  stripCanvas.width = STRIP_W;
  stripCanvas.height = STRIP_H;
  const stripCtx = stripCanvas.getContext("2d");

  stripCtx.fillStyle = template.stripColor;
  stripCtx.fillRect(0, 0, STRIP_W, STRIP_H);

  const slots = getSlots();
  slots.forEach((slot, index) => {
    drawPhotoInSlot(stripCtx, slot, index, photos);
  });

  // Footer 1
  stripCtx.save();
  stripCtx.fillStyle = template.footer1Color;
  stripCtx.textAlign = "center";
  stripCtx.textBaseline = "middle";
  stripCtx.translate(STRIP_W / 2, 1490);
  stripCtx.rotate((template.footer1Rotate || 0) * Math.PI / 180);
  stripCtx.font = `bold ${template.footer1Size}px "${template.footer1Font}"`;
  stripCtx.fillText(template.footer1, 0, 0);
  stripCtx.restore();

  // Footer 2
  stripCtx.save();
  stripCtx.fillStyle = template.footer2Color;
  stripCtx.textAlign = "center";
  stripCtx.textBaseline = "middle";
  stripCtx.translate(STRIP_W / 2, 1540);
  stripCtx.rotate((template.footer2Rotate || 0) * Math.PI / 180);
  stripCtx.font = `${template.footer2Size}px "${template.footer2Font}"`;
  stripCtx.fillText(template.footer2, 0, 0);
  stripCtx.restore();

  // Footer 3
  stripCtx.save();
  stripCtx.fillStyle = template.footer3Color;
  stripCtx.textAlign = "center";
  stripCtx.textBaseline = "middle";
  stripCtx.translate(STRIP_W / 2, 1590);
  stripCtx.rotate((template.footer3Rotate || 0) * Math.PI / 180);
  stripCtx.font = `${template.footer3Size}px "${template.footer3Font}"`;
  stripCtx.fillText(template.footer3, 0, 0);
  stripCtx.restore();

  // Teks tambahan pengguna
  template.texts.forEach(item => {
    stripCtx.save();
    stripCtx.fillStyle = item.color;
    stripCtx.textAlign = "center";
    stripCtx.textBaseline = "middle";
    stripCtx.translate(item.x, item.y);
    stripCtx.rotate((item.rotate || 0) * Math.PI / 180);
    stripCtx.font = `${item.size}px "${item.font}"`;
    stripCtx.fillText(item.text, 0, 0);
    stripCtx.restore();
  });

  // Elemen / Sticker
  template.stickers.forEach((item, index) => {
    stripCtx.save();
    stripCtx.translate(item.x, item.y);
    stripCtx.rotate((item.rotate || 0) * Math.PI / 180);
    if (elementImages[index]) {
      const s = item.size || 100;
      stripCtx.drawImage(elementImages[index], -s/2, -s/2, s, s);
    } else if (item.emoji) {
      stripCtx.font = `${item.size}px Arial`;
      stripCtx.textAlign = "center";
      stripCtx.textBaseline = "middle";
      stripCtx.fillText(item.emoji, 0, 0);
    }
    stripCtx.restore();
  });

  // Lukis strip ke canvas utama
  ctx.save();
  ctx.shadowColor = "#00000035";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.drawImage(stripCanvas, stripX, stripY, stripWidth, stripHeight);
  ctx.restore();
}
async function createStaticImage() {
  const canvas = document.createElement("canvas");
  canvas.width = OUTPUT_W;
  canvas.height = OUTPUT_H;

  const ctx = canvas.getContext("2d");
  drawFinalComposition(ctx, capturedPhotos);

  finalImageBlob = await canvasToBlob(canvas, "image/jpeg", 0.94);

  if (!finalImageBlob) {
    throw new Error("Could not create final image.");
  }

  if (finalImageUrl) URL.revokeObjectURL(finalImageUrl);
  finalImageUrl = URL.createObjectURL(finalImageBlob);

  $("staticPreview").src = finalImageUrl;
  $("downloadStaticBtn").disabled = false;
}

/* ---------- COMPOSITE LIVE VIDEO ---------- */

async function createLiveVideo() {
  const message = $("liveMessage");

  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
    message.textContent =
      "Live video recording is not supported by this browser. You can still download the static photo.";
    $("downloadLiveBtn").disabled = true;
    return;
  }

  const canvas = document.createElement("canvas");
  canvas.width = OUTPUT_W;
  canvas.height = OUTPUT_H;

  const ctx = canvas.getContext("2d");
  const stream = canvas.captureStream(24);

  const mimeType = chooseRecorderMime();

  let recorder;

  try {
    recorder = new MediaRecorder(
      stream,
      mimeType ? { mimeType } : undefined
    );
  } catch (error) {
    message.textContent = "This browser cannot create the live video.";
    return;
  }

  const chunks = [];

  recorder.ondataavailable = event => {
    if (event.data && event.data.size) chunks.push(event.data);
  };

  const videos = [];

  for (let i = 0; i < capturedClips.length; i++) {
    const clip = capturedClips[i];

    if (!clip) {
      videos.push(null);
      continue;
    }

    const video = document.createElement("video");
    video.src = URL.createObjectURL(clip);
    video.muted = true;
    video.loop = true;
    video.playsInline = true;

    await new Promise(resolve => {
      video.onloadeddata = resolve;
      video.onerror = resolve;
      video.load();
    });

    videos.push(video);
  }

  const slots = getSlots();

  function drawVideoFrame() {
    drawBackdrop(ctx, OUTPUT_W, OUTPUT_H);

    const stripHeight = OUTPUT_H * (template.zoom / 100) * 0.95;
    const stripWidth = stripHeight / 3;
    const stripX = (OUTPUT_W - stripWidth) / 2;
    const stripY = (OUTPUT_H - stripHeight) / 2;

    const stripCanvas = document.createElement("canvas");
    stripCanvas.width = STRIP_W;
    stripCanvas.height = STRIP_H;

    const stripCtx = stripCanvas.getContext("2d");
    stripCtx.fillStyle = template.stripColor;
    stripCtx.fillRect(0, 0, STRIP_W, STRIP_H);

    slots.forEach((slot, index) => {
      const video = videos[index];

      if (video && video.readyState >= 2) {
        stripCtx.save();
        roundedRectPath(
          stripCtx,
          slot.x,
          slot.y,
          slot.w,
          slot.h,
          template.frameRadius
        );
        stripCtx.clip();
        stripCtx.fillStyle = template.slots[index].color || "#f3e6e9";
        stripCtx.fillRect(slot.x, slot.y, slot.w, slot.h);
        stripCtx.filter = getFilter();
        stripCtx.save();
stripCtx.translate(slot.x + slot.w, slot.y);
stripCtx.scale(-1, 1);
const pad = 8;
coverImage(stripCtx, video, pad, pad, slot.w - pad*2, slot.h - pad*2);
stripCtx.restore();
        stripCtx.filter = "none";
        stripCtx.restore();
        drawFrame(stripCtx, slot);
      } else {
        drawPhotoInSlot(stripCtx, slot, index, capturedPhotos);
      }
    });

        drawFooterAndExtras(stripCtx);
        
    ctx.save();
    ctx.shadowColor = "#00000035";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.drawImage(stripCanvas, stripX, stripY, stripWidth, stripHeight);
    ctx.restore();
  }

  // Start every photo clip so they play simultaneously in the strip.
  videos.forEach(video => {
  if (video) {
    video.muted = true;
    video.loop = true;
    video.currentTime = 0;
    video.play().catch(err => console.warn("Video skipped:", err));
  }
});

  drawVideoFrame();

  recorder.start();

  const frameTimer = setInterval(drawVideoFrame, 1000 / 24);

  await wait(LIVE_VIDEO_SECONDS * 1000);

  clearInterval(frameTimer);

  const recordingFinished = new Promise(resolve => {
    recorder.onstop = resolve;
  });

  recorder.stop();
  await recordingFinished;

  stream.getTracks().forEach(track => track.stop());

  videos.forEach(video => {
    if (video && video.src) URL.revokeObjectURL(video.src);
  });

  if (!chunks.length) {
    message.textContent = "Unable to create live video on this browser.";
    return;
  }

  liveVideoBlob = new Blob(chunks, {
    type: recorder.mimeType || "video/webm"
  });

  if (liveVideoUrl) URL.revokeObjectURL(liveVideoUrl);
  liveVideoUrl = URL.createObjectURL(liveVideoBlob);

  $("livePreview").src = liveVideoUrl;
  $("downloadLiveBtn").disabled = false;

  message.textContent =
    "Your moving photostrip is ready. All photo frames play together.";
}

/* ---------- PREPARE RESULTS ---------- */

async function createFinalResults() {
  $("uploadBtn").disabled = true;
  $("downloadStaticBtn").disabled = true;
  $("downloadLiveBtn").disabled = true;
  $("liveMessage").textContent = "Creating your live memory...";

  await createStaticImage();
  await createLiveVideo();

  $("uploadBtn").disabled = false;
}

/* ---------- DOWNLOADS ---------- */

function downloadBlob(blob, filename) {
  if (!blob) return;

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function downloadStatic() {
  downloadBlob(finalImageBlob, "PERSIDA12-Photostrip.jpg");
}

function downloadLive() {
  const extension = liveVideoBlob &&
    liveVideoBlob.type.includes("mp4") ? "mp4" : "webm";

  downloadBlob(liveVideoBlob, `PERSIDA12-Live-Memory.${extension}`);
}

/* ---------- QR CODE LIBRARY ---------- */

function loadQRCodeLibrary() {
  return new Promise((resolve, reject) => {
    if (window.QRCode) {
      resolve();
      return;
    }

    const script = document.createElement("script");
    script.src =
      "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";

    script.onload = resolve;
    script.onerror = reject;

    document.head.appendChild(script);
  });
}

/* ---------- UPLOAD TO GOOGLE DRIVE ---------- */

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onloadend = () => {
      const result = String(reader.result);
      resolve(result.split(",")[1]);
    };

    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function uploadToGallery() {
  if (!APPS_SCRIPT_URL ||
    APPS_SCRIPT_URL.includes("PASTE_YOUR")
  ) {
    alert(
      "Please add your Google Apps Script Web App URL in script.js before uploading and generating a QR code."
    );
    return;
  }

  if (!finalImageBlob) {
    alert("Your photostrip is not ready yet.");
    return;
  }

  const button = $("uploadBtn");
  button.disabled = true;
  button.textContent = "UPLOADING...";

  $("qrBox").classList.remove("hidden");
  $("uploadMessage").textContent = "Preparing your photos and video...";

  try {
    const files = [];

    files.push({
      name: "PERSIDA12-Photostrip.jpg",
      mimeType: "image/jpeg",
      base64: await blobToBase64(finalImageBlob)
    });

    for (let i = 0; i < capturedPhotos.length; i++) {
      const photoCanvas = document.createElement("canvas");
      photoCanvas.width = capturedPhotos[i].naturalWidth;
      photoCanvas.height = capturedPhotos[i].naturalHeight;

      photoCanvas.getContext("2d").drawImage(
        capturedPhotos[i],
        0,
        0
      );

      const photoBlob = await canvasToBlob(
        photoCanvas,
        "image/jpeg",
        0.9
      );

      files.push({
        name: `PERSIDA12-Photo-${i + 1}.jpg`,
        mimeType: "image/jpeg",
        base64: await blobToBase64(photoBlob)
      });
    }

    if (liveVideoBlob) {
      const extension = liveVideoBlob.type.includes("mp4")
        ? "mp4"
        : "webm";

      files.push({
        name: `PERSIDA12-Live-Memory.${extension}`,
        mimeType: liveVideoBlob.type || "video/webm",
        base64: await blobToBase64(liveVideoBlob)
      });
    }

    $("uploadMessage").textContent = "Uploading to Google Drive...";

    const response = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      body: JSON.stringify({
        event: "PERSIDA 12 Appreciation Night",
        date: "17.11.2026",
        files
      })
    });

    if (!response.ok) {
      throw new Error(`Upload failed: ${response.status}`);
    }

    const result = await response.json();

    const uploadedFiles = result.files;

if (!uploadedFiles || !Array.isArray(uploadedFiles) || uploadedFiles.length === 0) {
  throw new Error("Tiada fail yang dimuat naik.");
}

const folderUrl = uploadedFiles[0].guestFolderUrl;

if (!folderUrl) {
  throw new Error(
    "Upload response did not include a guest folder URL. Check your Apps Script response."
  );
}

    await loadQRCodeLibrary();

    $("qrImage").innerHTML = "";

    new QRCode($("qrImage"), {
      text: folderUrl,
      width: 200,
      height: 200,
      correctLevel: QRCode.CorrectLevel.H
    });

    $("uploadMessage").textContent =
      "Done! Scan this QR code to access your photos and video.";

    button.textContent = "SAVED TO GALLERY";
  } catch (error) {
    console.error(error);
    $("uploadMessage").textContent =
      "Upload failed. Please check your internet connection and Apps Script setup.";

    button.disabled = false;
    button.textContent = "TRY UPLOAD AGAIN";
  }
}

/* ---------- RETAKE ---------- */

function retakePhotos() {
  capturedPhotos = [];
  capturedClips = [];

  finalImageBlob = null;
  liveVideoBlob = null;

  if (finalImageUrl) URL.revokeObjectURL(finalImageUrl);
  if (liveVideoUrl) URL.revokeObjectURL(liveVideoUrl);

  finalImageUrl = "";
  liveVideoUrl = "";

  $("qrImage").innerHTML = "";
  $("qrBox").classList.add("hidden");
  $("progressInner").style.width = "0%";

  openCamera();
}

/* ---------- INITIALISE BUTTONS ---------- */

function bindNavigation() {
  $("openCameraBtn").addEventListener("click", openCamera);
  $("openStudioBtn").addEventListener("click", openStudio);

  $("studioBackBtn").addEventListener("click", openHome);
  $("cameraBackBtn").addEventListener("click", openHome);

  $("captureBtn").addEventListener("click", startPhotoSession);

  $("downloadStaticBtn").addEventListener("click", downloadStatic);
  $("downloadLiveBtn").addEventListener("click", downloadLive);

  $("uploadBtn").addEventListener("click", uploadToGallery);
  $("retakeBtn").addEventListener("click", retakePhotos);
}

/* ---------- START APP ---------- */

async function initialise() {
  template = getSavedTemplate();

  ensureSlots();
  applyTemplateControls();

  bindNavigation();
  bindStudioControls();

  renderStudio();
  showPage("home");

  console.log("PERSIDA 12 Photobooth is ready.");
}

function getFilter() {
  switch (template.photoFilter) {
    case "soft": return "brightness(1.05) contrast(0.95) saturate(1.1)";
    case "warm": return "sepia(0.15) saturate(1.2) brightness(1.02)";
    case "bw": return "grayscale(1)";
    case "vintage": return "sepia(0.25) contrast(0.9) brightness(1.05) saturate(0.85)";
    default: return "none";
  }
}
document.addEventListener("DOMContentLoaded", initialise)

function exportAsStaticImage() {
  const canvas = document.getElementById("studioStrip");
  const tempCanvas = document.createElement("canvas");
  tempCanvas.width = OUTPUT_W;
  tempCanvas.height = OUTPUT_H;
  const ctx = tempCanvas.getContext("2d");

  drawStrip(ctx, capturedPhotos);

  tempCanvas.toBlob(blob => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `photostrip_${Date.now()}.jpg`;
    link.click();
    URL.revokeObjectURL(link.href);
  }, "image/jpeg", 0.92);

  alert("✅ Gambar statik disimpan!");
}

// === 2️⃣ ANIMASI: 3 GAMBAR GERAK SERENTAK ===
function startAnimationOnly(durationSec = 5) {
  if (animationRunning) return;
  animationRunning = true;

  const canvas = document.getElementById("studioStrip");
  const ctx = canvas.getContext("2d");
  const startTime = performance.now();
  const endTime = startTime + durationSec * 1000;

  function animate() {
    if (!animationRunning) return;

    const now = performance.now();
    const elapsed = now - startTime;

    ctx.clearRect(0, 0, STRIP_W, STRIP_H);
    drawStrip(ctx, capturedPhotos);

    if (capturedPhotos.length === 3) {
      drawMovingFrame(ctx, capturedPhotos[0], 0, elapsed);
      drawMovingFrame(ctx, capturedPhotos[1], 1, elapsed);
      drawMovingFrame(ctx, capturedPhotos[2], 2, elapsed);
    }

    if (now < endTime) {
      animationFrameId = requestAnimationFrame(animate);
    } else {
      animationRunning = false;
      renderStudio();
    }
  }
  animate();
}

function stopAnimationOnly() {
  animationRunning = false;
  if (animationFrameId) {
    cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
  }
}

function drawMovingFrame(ctx, img, frameIndex, elapsed) {
  const w = img.width;
  const h = img.height;
  const baseScale = Math.min(STRIP_W / w, STRIP_H / h) * 0.78;

  const offsetX = Math.sin(elapsed / 180 + frameIndex * 2) * 5;
  const offsetY = Math.cos(elapsed / 220 + frameIndex * 1.5) * 4;
  const scale = baseScale + Math.sin(elapsed / 300 + frameIndex) * 0.015;
  const rotation = Math.sin(elapsed / 400 + frameIndex) * 0.025;

  const positions = [
    { x: STRIP_W / 2, y: STRIP_H * 0.25 },
    { x: STRIP_W / 2, y: STRIP_H * 0.50 },
    { x: STRIP_W / 2, y: STRIP_H * 0.75 }
  ];

  const pos = positions[frameIndex];

  ctx.save();
  ctx.translate(pos.x + offsetX, pos.y + offsetY);
  ctx.rotate(rotation);
  ctx.scale(scale, scale);

  const drawW = w * baseScale;
  const drawH = h * baseScale;
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

  ctx.restore();
}

// === 3️⃣ SIMPAN SEBAGAI VIDEO 5 SAAT ===
async function exportAsShortVideo(durationSec = 5) {
  if (capturedPhotos.length < 3) {
    alert("⚠️ Sila ambil 3 gambar dahulu!");
    return;
  }

  const canvas = document.getElementById("studioStrip");
  const stream = canvas.captureStream(30);
  recordedChunks = [];

  try {
    videoRecorder = new MediaRecorder(stream, { mimeType: "video/webm" });
  } catch (e) {
    alert("⚠️ Sila guna Chrome / Edge untuk simpan video.");
    return;
  }

  videoRecorder.ondataavailable = e => {
    if (e.data.size > 0) recordedChunks.push(e.data);
  };

  videoRecorder.onstop = () => {
    const blob = new Blob(recordedChunks, { type: "video/webm" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `photostrip_video_${Date.now()}.webm`;
    link.click();
    URL.revokeObjectURL(url);
    alert("✅ Video 5 saat disimpan!");
  };

  startAnimationOnly(durationSec);
  videoRecorder.start();

  setTimeout(() => {
    if (videoRecorder && videoRecorder.state !== "inactive") {
      videoRecorder.stop();
      stopAnimationOnly();
    }
  }, durationSec * 1000);
}
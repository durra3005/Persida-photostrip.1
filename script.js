/* =========================================================
   PERSIDA 12 PHOTOBOOTH — VERSI FINAL SEMUA BERFUNGSI
   ========================================================= */

const APPS_SCRIPT_URL = "PASTE_YOUR_APPSCRIPT_URL_DI_SINI";

const OUTPUT_W = 1080;
const OUTPUT_H = 1920;
const STRIP_W = 600;
const STRIP_H = 1800;
const CAPTURE_SECONDS = 3;
const LIVE_VIDEO_SECONDS = 5;

const $ = id => document.getElementById(id);

let cameraStream = null;
let videoElement = null;
let capturedPhotos = [];
let template = null;
let selectedElementIndex = -1;
let selectedTextIndex = -1;
let slotImages = [];
let elementImages = [];

/* =========================================================
   DEFAULT TEMPLATE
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

/* =========================================================
   INITIALIZE
   ========================================================= */
function init() {
  template = createDefaultTemplate();
  bindEvents();
  console.log("✅ Dola PhotoBooth sedia digunakan!");
}

/* =========================================================
   EVENT LISTENERS — SEMUA BUTTON BERFUNGSI
   ========================================================= */
function bindEvents() {
  // Navigation buttons
  const homeBtn = $("homeBtn");
  const startBtn = $("startBtn");
  const studioBtn = $("studioBtn");
  const backHomeBtns = document.querySelectorAll(".backHomeBtn");
  const captureBtn = $("captureBtn");
  const addTextBtn = $("addTextBtn");
  const addStickerBtn = $("addStickerBtn");
  const saveDesignBtn = $("saveDesignBtn");
  const downloadBtn = $("downloadBtn");
  
  if (homeBtn) homeBtn.addEventListener("click", () => showPage("homePage"));
  if (startBtn) startBtn.addEventListener("click", () => showPage("cameraPage"));
  if (studioBtn) studioBtn.addEventListener("click", () => { showPage("studioPage"); setTimeout(renderStudio, 100); });
  
  backHomeBtns.forEach(btn => {
    btn.addEventListener("click", () => { stopCamera(); showPage("homePage"); });
  });
  
  if (captureBtn) captureBtn.addEventListener("click", capturePhoto);
  if (addTextBtn) addTextBtn.addEventListener("click", addNewText);
  if (addStickerBtn) addStickerBtn.addEventListener("click", addNewSticker);
  if (saveDesignBtn) saveDesignBtn.addEventListener("click", saveDesign);
  if (downloadBtn) downloadBtn.addEventListener("click", downloadStrip);
  
  // Footer controls — sambungkan supaya bila tukar terus nampak kesan
  ["footer1","footer2","footer3"].forEach(id => {
    const el = $(id);
    const elSize = $(id+"Size");
    const elRotate = $(id+"Rotate");
    const elFont = $(id+"Font");
    
    if (el) el.addEventListener("input", () => { template[id] = el.value; renderStudio(); });
    if (elSize) elSize.addEventListener("input", () => { template[id+"Size"] = Number(elSize.value); renderStudio(); });
    if (elRotate) elRotate.addEventListener("input", () => { template[id+"Rotate"] = Number(elRotate.value); renderStudio(); });
    if (elFont) elFont.addEventListener("change", () => { template[id+"Font"] = elFont.value; renderStudio(); });
  });
  
  // Element size control
  const elementSize = $("elementSize");
  if (elementSize) {
    elementSize.addEventListener("input", () => {
      if (selectedElementIndex >= 0 && template.stickers[selectedElementIndex]) {
        template.stickers[selectedElementIndex].size = Number(elementSize.value);
        renderStudio();
      }
    });
  }
  
  // Studio canvas click — pilih elemen
  const canvas = $("studioCanvas");
  if (canvas) canvas.addEventListener("click", handleCanvasClick);
}

/* =========================================================
   PAGE NAVIGATION
   ========================================================= */
function showPage(pageId) {
  ["homePage","cameraPage","studioPage","resultPage"].forEach(id => {
    const el = $(id);
    if (el) el.style.display = id === pageId ? "block" : "none";
  });
  
  if (pageId === "cameraPage") {
    setTimeout(startCamera, 100);
  }
}

/* =========================================================
   CAMERA FUNCTIONS — DIPERBAIKI
   ========================================================= */
async function startCamera() {
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert("⚠️ Browser tak support kamera. Guna Chrome atau pastikan guna HTTPS.");
      return;
    }
    
    $("cameraStatus").textContent = "Memuatkan kamera...";
    
    cameraStream = await navigator.mediaDevices.getUserMedia({ 
      video: { width: 1280, height: 720, facingMode: "user" },
      audio: false
    });
    
    videoElement = $("video");
    if (videoElement) {
      videoElement.srcObject = cameraStream;
      await videoElement.play();
    }
    
    $("cameraStatus").textContent = "Kamera sedia!";
    $("captureBtn").disabled = false;
    $("captureBtn").textContent = "AMBIL GAMBAR (" + (capturedPhotos.length + 1) + "/3)";
    
  } catch (err) {
    console.error("Camera error:", err);
    $("cameraStatus").textContent = "Ralat: " + err.message;
    alert("Tidak boleh akses kamera. Sila benarkan kebenaran kamera.");
  }
}

function stopCamera() {
  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
  }
  if (videoElement) {
    videoElement.srcObject = null;
    videoElement = null;
  }
  capturedPhotos = [];
}

function capturePhoto() {
  if (!videoElement) return;
  
  try {
    const canvas = document.createElement("canvas");
    canvas.width = videoElement.videoWidth || 640;
    canvas.height = videoElement.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    
    // Flip untuk selfie view
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
    
    const imageData = canvas.toDataURL("image/jpeg", 0.85);
    capturedPhotos.push(imageData);
    
    $("cameraStatus").textContent = "Gambar " + capturedPhotos.length + " berjaya!";
    
    if (capturedPhotos.length >= 3) {
      $("captureBtn").disabled = true;
      $("captureBtn").textContent = "Memproses...";
      
      // Tunggu sekejap, terus ke result page
      setTimeout(() => {
        stopCamera();
        showPage("resultPage");
        renderResultStrip();
      }, 800);
    } else {
      $("captureBtn").textContent = "AMBIL GAMBAR (" + (capturedPhotos.length + 1) + "/3)";
    }
    
  } catch (err) {
    console.error("Capture error:", err);
    $("cameraStatus").textContent = "Ralat ambil gambar: " + err.message;
  }
}

/* =========================================================
   STUDIO — RENDER & FUNGSI
   ========================================================= */
function renderStudio() {
  const preview = $("studioPreview");
  if (!preview) return;
  
  const canvas = document.createElement("canvas");
  canvas.width = STRIP_W;
  canvas.height = STRIP_H;
  const ctx = canvas.getContext("2d");
  
  drawFullStrip(ctx);
  
  preview.innerHTML = "";
  preview.appendChild(canvas);
}

function renderResultStrip() {
  const preview = $("resultPreview");
  if (!preview) return;
  
  const canvas = document.createElement("canvas");
  canvas.width = STRIP_W;
  canvas.height = STRIP_H;
  const ctx = canvas.getContext("2d");
  
  drawFullStrip(ctx, true);
  
  preview.innerHTML = "";
  preview.appendChild(canvas);
}

function drawFullStrip(ctx, useCapturedPhotos=false) {
  // Background
  ctx.fillStyle = template.stripColor;
  ctx.fillRect(0, 0, STRIP_W, STRIP_H);
  
  // Draw photos slots
  const slots = getSlotPositions();
  slots.forEach((slot, i) => {
    drawPhotoSlot(ctx, slot, i, useCapturedPhotos);
  });
  
  // Draw footers — ROTATE & FONT BERFUNGSI SEKARANG
  const centerX = STRIP_W / 2;
  
  // Footer 1
  ctx.save();
  ctx.fillStyle = "#8f6a78";
  ctx.font = `bold ${template.footer1Size}px "${template.footer1Font}"`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.translate(centerX, 1490);
  ctx.rotate(template.footer1Rotate * Math.PI / 180);
  ctx.fillText(template.footer1, 0, 0);
  ctx.restore();
  
  // Footer 2
  ctx.save();
  ctx.fillStyle = "#8f6a78";
  ctx.font = `${template.footer2Size}px "${template.footer2Font}"`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.translate(centerX, 1540);
  ctx.rotate(template.footer2Rotate * Math.PI / 180);
  ctx.fillText(template.footer2, 0, 0);
  ctx.restore();
  
  // Footer 3
  ctx.save();
  ctx.fillStyle = "#8f6a78";
  ctx.font = `${template.footer3Size}px "${template.footer3Font}"`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.translate(centerX, 1590);
  ctx.rotate(template.footer3Rotate * Math.PI / 180);
  ctx.fillText(template.footer3, 0, 0);
  ctx.restore();
  
  // Draw stickers — saiz boleh ubah
  template.stickers.forEach((item, i) => {
    ctx.save();
    const size = item.size || 60;
    ctx.font = `${size}px Arial`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(item.emoji || "❤️", item.x, item.y);
    ctx.restore();
  });
  
  // Draw text
  template.texts.forEach(t => {
    ctx.save();
    ctx.fillStyle = t.color || "#000";
    ctx.font = `${t.size}px "${t.font || "Arial"}"`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(t.text, t.x, t.y);
    ctx.restore();
  });
}

function getSlotPositions() {
  const count = 3;
  const top = 65;
  const bottom = 1370;
  const gap = 28;
  const h = (bottom - top - gap * (count - 1)) / count;
  const w = 480;
  const x = 60;
  
  return [
    { x, y: top, w, h },
    { x, y: top + h + gap, w, h },
    { x, y: top + (h + gap)*2, w, h }
  ];
}

function drawPhotoSlot(ctx, slot, index, useCaptured) {
  ctx.fillStyle = "#eee";
  ctx.fillRect(slot.x, slot.y, slot.w, slot.h);
  
  if (useCaptured && capturedPhotos[index]) {
    const img = new Image();
    img.onload = () => {
      const aspect = img.width / img.height;
      let drawW = slot.w, drawH = slot.w / aspect;
      if (drawH < slot.h) {
        ctx.drawImage(img, slot.x, slot.y + (slot.h - drawH)/2, drawW, drawH);
      } else {
        let cropH = slot.h;
        let cropW = slot.h * aspect;
        ctx.drawImage(img, (img.width-cropW)/2, 0, cropW, img.height, slot.x, slot.y, slot.w, slot.h);
      }
      renderResultStrip();
    };
    img.src = capturedPhotos[index];
  }
  
  ctx.strokeStyle = template.frameColor;
  ctx.lineWidth = template.frameWidth;
  ctx.strokeRect(slot.x, slot.y, slot.w, slot.h);
}

function addNewText() {
  template.texts.push({
    text: "Teks Baru",
    x: STRIP_W/2,
    y: 750,
    size: 24,
    font: "Arial",
    color: "#000000"
  });
  renderStudio();
}

function addNewSticker() {
  template.stickers.push({
    emoji: "❤️",
    x: STRIP_W/2,
    y: 600,
    size: 60
  });
  selectedElementIndex = template.stickers.length - 1;
  renderStudio();
}

function handleCanvasClick(e) {
  const rect = e.target.getBoundingClientRect();
  const x = (e.clientX - rect.left) * (STRIP_W / rect.width);
  const y = (e.clientY - rect.top) * (STRIP_H / rect.height);
  
  // Cari elemen yang diklik
  let found = false;
  template.stickers.forEach((item, i) => {
    const dist = Math.sqrt((x - item.x)**2 + (y - item.y)**2);
    if (dist < (item.size || 60)/2) {
      selectedElementIndex = i;
      const sizeControl = $("elementSize");
      if (sizeControl) sizeControl.value = item.size || 60;
      found = true;
    }
  });
  
  if (!found) selectedElementIndex = -1;
  renderStudio();
}

function saveDesign() {
  localStorage.setItem("photoboothTemplate", JSON.stringify(template));
  alert("✅ Reka bentuk disimpan!");
}

function downloadStrip() {
  const canvas = document.querySelector("#resultPreview canvas") || 
                 document.querySelector("#studioPreview canvas");
  if (!canvas) {
    alert("⚠️ Tiada gambar untuk dimuat turun");
    return;
  }
  
  const link = document.createElement("a");
  link.download = "photobooth-" + new Date().toISOString().slice(0,10) + ".png";
  link.href = canvas.toDataURL("image/png");
  link.click();
}

// Start
document.addEventListener("DOMContentLoaded", init);
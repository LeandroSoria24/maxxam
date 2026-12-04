import { CONFIG } from "./config.js";
import { state } from "./state.js";
import { addToCart } from "./cart.js";
import {
  bindImages,
  closeModal,
  computeProductPricing,
  esc,
  formatNumber,
  getVideoEmbed,
  imgUrl,
  normalize,
  openModal,
  openWhatsApp,
} from "./utils.js";

let detailProd = null;
let detailQtyVal = 1;
let detailZoomed = false;
let lbScale = 1;
let mediaItems = [];

function buildDescription(p) {
  if (p.descripcion) return p.descripcion;
  const n = normalize(p.nombre);
  const c = normalize(p.categoria);
  const extras = [];

  if (/\b2\s*bat/.test(n)) extras.push("incluye 2 baterías recargables");
  else if (/\b1\s*bat/.test(n)) extras.push("incluye batería recargable");

  const nm = p.nombre.match(/(\d+\s*nm)/i);
  if (nm) extras.push(`torque de ${nm[1].toUpperCase()}`);

  const volt = p.nombre.match(/(\d+\s*v)\b/i);
  if (volt) extras.push(`potencia de ${volt[1].toUpperCase()}`);

  const extraTxt = extras.length ? ` (${extras.join(", ")})` : "";

  if (
    c.includes("herramienta") ||
    /llave|taladro|rotomartillo|amoladora|sierra|atornillador|impacto/.test(n)
  ) {
    return `${p.nombre}${extraTxt}. Herramienta resistente pensada para trabajo exigente y uso diario. Disponible con retiro en ${CONFIG.brandName} y financiación en cuotas.`;
  }
  if (
    c.includes("barber") ||
    /cortadora|patillera|afeitadora|maquina|secador|planchita/.test(n)
  ) {
    return `${p.nombre}${extraTxt}. Ideal para barbería profesional o cuidado personal diario, con excelente precisión y rendimiento. Consultá disponibilidad por WhatsApp.`;
  }
  if (
    c.includes("tecnolog") ||
    c.includes("gaming") ||
    /joystick|ps4|ps5|auricular|parlante|celular|tv|notebook|smart/.test(n)
  ) {
    return `${p.nombre}${extraTxt}. Excelente relación precio-calidad, listo para disfrutar desde el primer día. Consultanos por stock y medios de pago en cuotas.`;
  }
  if (
    c.includes("hogar") ||
    c.includes("electro") ||
    /pava|ventilador|microondas|heladera|lavarropas|colchon|aire/.test(n)
  ) {
    return `${p.nombre}${extraTxt}. Práctico y funcional para tu hogar, con precio especial de contado y opciones en cuotas con GO Cuotas o Tarjeta Naranja.`;
  }

  return `${p.nombre}${extraTxt}. Disponible en ${CONFIG.brandName} con precio especial de contado y financiación en cuotas. Retiro inmediato en nuestro local.`;
}

function updateDetailTotals() {
  if (!detailProd) return;
  const q = detailQtyVal;
  const { precio, cantCuotas, cuota3, cuotaLarga } = computeProductPricing(detailProd);

  document.getElementById("detailQty").textContent = q;
  document.getElementById("detailPriceLbl").textContent =
    q > 1 ? `Contado / transferencia (${q} unidades)` : "Contado / transferencia";
  document.getElementById("detailPrice").textContent = `$${formatNumber(precio * q)}`;

  const unitNote = document.getElementById("detailUnitNote");
  if (q > 1) {
    unitNote.textContent = `$${formatNumber(precio)} c/u`;
    unitNote.classList.remove("d-none");
  } else {
    unitNote.classList.add("d-none");
  }

  document.getElementById("detailCuota3").textContent = `3 cuotas de $${formatNumber(cuota3 * q)}`;
  document.getElementById("detailCuotaLarga").textContent = `${cantCuotas} cuotas de $${formatNumber(cuotaLarga * q)}`;
  document.getElementById("detailAddBtn").textContent =
    q > 1 ? `Agregar ${q} al pedido` : "Agregar al pedido";
}

function stepDetailQty(delta) {
  detailQtyVal = Math.max(1, Math.min(CONFIG.maxCartItemQty, detailQtyVal + delta));
  updateDetailTotals();
}

function resetDetailZoom() {
  detailZoomed = false;
  const box = document.getElementById("detailMedia");
  const img = document.getElementById("detailImg");
  const hint = document.getElementById("zoomHint");
  if (!box || !img) return;
  box.classList.remove("zoomed");
  img.style.transformOrigin = "center center";
  img.style.transform = "scale(1)";
  if (hint) hint.textContent = "Tocá para zoom";
}

function clearDetailVideo() {
  const box = document.getElementById("detailMedia");
  const vBox = document.getElementById("detailVideoBox");
  if (box) box.classList.remove("is-video");
  if (vBox) vBox.innerHTML = "";
}

function showDetailImage(src, alt) {
  clearDetailVideo();
  resetDetailZoom();
  const img = document.getElementById("detailImg");
  if (!img) return;
  img.dataset.fallbackApplied = "";
  img.src = imgUrl(src);
  img.alt = alt || "";
}

function showDetailVideo(videoUrl) {
  resetDetailZoom();
  const embed = getVideoEmbed(videoUrl);
  if (!embed) return;
  const box = document.getElementById("detailMedia");
  const vBox = document.getElementById("detailVideoBox");
  if (!box || !vBox) return;

  vBox.innerHTML =
    embed.type === "video"
      ? `<video src="${esc(embed.src)}" controls playsinline autoplay></video>`
      : `<iframe src="${esc(embed.src)}" allow="autoplay; fullscreen" allowfullscreen title="Video del producto"></iframe>`;
  box.classList.add("is-video");
}

function buildDetailMediaTabs(p) {
  const tabsEl = document.getElementById("detailMediaTabs");
  if (!tabsEl) return;

  mediaItems = [{ kind: "img", label: "Foto", src: p.imagen }];
  if (p.foto2) mediaItems.push({ kind: "img", label: "Foto 2", src: p.foto2 });
  if (p.foto3) mediaItems.push({ kind: "img", label: "Foto 3", src: p.foto3 });
  if (p.video && getVideoEmbed(p.video)) {
    mediaItems.push({ kind: "video", label: "Video ▶", src: p.video });
  }

  if (mediaItems.length <= 1) {
    tabsEl.classList.add("d-none");
    tabsEl.innerHTML = "";
    return;
  }

  tabsEl.innerHTML = mediaItems
    .map(
      (it, i) =>
        `<button type="button" class="media-tab ${i === 0 ? "active" : ""}" data-media-idx="${i}">${it.label}</button>`
    )
    .join("");
  tabsEl.classList.remove("d-none");
}

function openZoomLightbox(src, title) {
  lbScale = 1.4;
  document.getElementById("zoomLbImg").src = src;
  document.getElementById("zoomLbTitle").textContent = title || "";
  applyLightboxZoom();
  document.getElementById("zoomLightbox").classList.add("show");
  document.body.classList.add("lightbox-open");
}

function setLightboxZoom(delta) {
  lbScale = Math.max(1, Math.min(4, +(lbScale + delta).toFixed(2)));
  applyLightboxZoom();
}

function applyLightboxZoom() {
  document.getElementById("zoomLbImg").style.transform = `scale(${lbScale})`;
  document.getElementById("zoomLbPct").textContent = `${Math.round(lbScale * 100)}%`;
}

function closeZoomLightbox() {
  const lb = document.getElementById("zoomLightbox");
  if (!lb || !lb.classList.contains("show")) return;
  lb.classList.remove("show");
  document.body.classList.remove("lightbox-open");
}

function renderSimilarProducts(p) {
  const wrap = document.getElementById("similarWrap");
  const grid = document.getElementById("similarGrid");
  if (!wrap || !grid) return;

  const words = p._name.split(/\s+/).filter(w => w.length > 2);
  const others = state.productsList.filter(x => String(x.id) !== String(p.id));
  if (!others.length) {
    wrap.classList.add("d-none");
    return;
  }

  const score = x => {
    let s = 0;
    if (p.categoria && normalize(x.categoria) === normalize(p.categoria)) s += 100;
    words.forEach(w => {
      if (x._name.includes(w)) s += 20;
    });
    const diff = Math.abs((Number(x.precio) || 0) - (Number(p.precio) || 0));
    s -= diff / 100000;
    return s;
  };

  const similar = [...others].sort((a, b) => score(b) - score(a)).slice(0, 4);
  grid.innerHTML = similar
    .map(
      s => `
      <div class="similar-card" role="button" tabindex="0" data-sim-id="${esc(s.id)}">
        <img src="${esc(imgUrl(s.imagen))}" alt="${esc(s.nombre)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-prod-img="1">
        <div class="similar-name">${esc(s.nombre)}</div>
        <div class="similar-price">$${formatNumber(s.precio)}</div>
      </div>`
    )
    .join("");

  bindImages(grid);
  wrap.classList.remove("d-none");
}

export function openProductDetail(id) {
  const p = state.productsList.find(x => String(x.id) === String(id));
  if (!p) return;

  detailProd = p;
  detailQtyVal = 1;

  document.getElementById("detailCat").textContent = (p.categoria || "Catálogo").toUpperCase();
  document
    .getElementById("detailNewBadge")
    .classList.toggle("d-none", !state.newProductIds.has(String(p.id)));
  document.getElementById("detailCode").textContent = `CÓD. #${p.id}`;
  document.getElementById("detailName").textContent = p.nombre;
  document.getElementById("detailDesc").textContent = buildDescription(p);

  showDetailImage(p.imagen, p.nombre);
  buildDetailMediaTabs(p);
  updateDetailTotals();
  renderSimilarProducts(p);

  const modalBody = document.getElementById("productModalBody");
  if (modalBody) modalBody.scrollTop = 0;

  openModal("productModal");
}

export function initProductDetail() {
  const box = document.getElementById("detailMedia");
  const img = document.getElementById("detailImg");
  const hint = document.getElementById("zoomHint");
  const expandBtn = document.getElementById("zoomExpandBtn");

  if (img) {
    img.addEventListener("error", () => {
      if (img.dataset.fallbackApplied !== "1") {
        img.dataset.fallbackApplied = "1";
        img.src = CONFIG.placeholderImg;
      }
    });
  }

  const setOrigin = (clientX, clientY) => {
    const r = box.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100));
    const y = Math.max(0, Math.min(100, ((clientY - r.top) / r.height) * 100));
    img.style.transformOrigin = `${x}% ${y}%`;
  };

  if (box && img && hint) {
    box.addEventListener("click", e => {
      if (box.classList.contains("is-video") || e.target.closest("#zoomExpandBtn")) return;
      detailZoomed = !detailZoomed;
      box.classList.toggle("zoomed", detailZoomed);
      if (detailZoomed) {
        setOrigin(e.clientX, e.clientY);
        img.style.transform = "scale(2.3)";
        hint.textContent = "Tocá para alejar";
      } else {
        resetDetailZoom();
      }
    });

    box.addEventListener("mousemove", e => {
      if (detailZoomed) setOrigin(e.clientX, e.clientY);
    });
    box.addEventListener("mouseleave", () => {
      if (detailZoomed) resetDetailZoom();
    });
    box.addEventListener(
      "touchmove",
      e => {
        if (detailZoomed && e.touches[0]) {
          e.preventDefault();
          setOrigin(e.touches[0].clientX, e.touches[0].clientY);
        }
      },
      { passive: false }
    );
  }

  expandBtn?.addEventListener("click", e => {
    e.stopPropagation();
    openZoomLightbox(img.src, document.getElementById("detailName")?.textContent);
  });

  document.getElementById("detailMediaTabs")?.addEventListener("click", e => {
    const btn = e.target.closest("[data-media-idx]");
    if (!btn || !detailProd) return;
    e.currentTarget.querySelectorAll(".media-tab").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    const item = mediaItems[Number(btn.dataset.mediaIdx)];
    if (!item) return;
    if (item.kind === "video") showDetailVideo(item.src);
    else showDetailImage(item.src, detailProd.nombre);
  });

  const simGrid = document.getElementById("similarGrid");
  if (simGrid) {
    simGrid.addEventListener("click", e => {
      const card = e.target.closest("[data-sim-id]");
      if (card) openProductDetail(card.dataset.simId);
    });
    simGrid.addEventListener("keydown", e => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const card = e.target.closest("[data-sim-id]");
      if (card) {
        e.preventDefault();
        openProductDetail(card.dataset.simId);
      }
    });
  }

  document.getElementById("detailQtyMinus")?.addEventListener("click", () => stepDetailQty(-1));
  document.getElementById("detailQtyPlus")?.addEventListener("click", () => stepDetailQty(1));

  document.getElementById("detailAddBtn")?.addEventListener("click", () => {
    if (!detailProd) return;
    addToCart(detailProd.id, detailQtyVal);
    closeModal("productModal");
  });

  document.getElementById("detailWaBtn")?.addEventListener("click", () => {
    if (!detailProd) return;
    const subtotal = (Number(detailProd.precio) || 0) * detailQtyVal;
    const msg =
      detailQtyVal > 1
        ? `¡Hola ${CONFIG.brandName}! Quería consultar por:\n▪ ${detailQtyVal}x ${detailProd.nombre} ($${formatNumber(subtotal)})`
        : `¡Hola ${CONFIG.brandName}! Quería consultar por:\n▪ ${detailProd.nombre} ($${formatNumber(subtotal)})`;
    openWhatsApp(msg);
  });

  document.getElementById("zoomOutBtn")?.addEventListener("click", () => setLightboxZoom(-0.4));
  document.getElementById("zoomInBtn")?.addEventListener("click", () => setLightboxZoom(0.4));
  document.getElementById("zoomCloseBtn")?.addEventListener("click", closeZoomLightbox);

  const stage = document.getElementById("zoomLbStage");
  if (stage) {
    stage.addEventListener("click", e => {
      if (e.target === stage) closeZoomLightbox();
    });
    stage.addEventListener(
      "wheel",
      e => {
        e.preventDefault();
        setLightboxZoom(e.deltaY < 0 ? 0.25 : -0.25);
      },
      { passive: false }
    );
  }

  document.addEventListener("keydown", e => {
    if (e.key === "Escape") closeZoomLightbox();
  });

  document.getElementById("productModal")?.addEventListener("modal:closed", () => {
    resetDetailZoom();
    clearDetailVideo();
  });
}

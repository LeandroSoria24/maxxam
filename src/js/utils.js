import { CONFIG } from "./config.js";

const ESC_MAP = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function esc(str) {
  return String(str ?? "").replace(/[&<>"']/g, c => ESC_MAP[c]);
}

export function normalize(str) {
  return String(str ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function formatNumber(num) {
  return Math.round(Number(num) || 0).toLocaleString("es-AR");
}

export function pad(n) {
  return String(n).padStart(2, "0");
}

export function isSafeHttpUrl(url) {
  try {
    const parsed = new URL(String(url ?? "").trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function imgUrl(url) {
  const u = String(url ?? "").trim();
  if (!u || !isSafeHttpUrl(u)) return CONFIG.placeholderImg;
  const driveMatch = u.match(
    /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{20,})/
  );
  if (driveMatch) {
    return `https://lh3.googleusercontent.com/d/${driveMatch[1]}=w800`;
  }
  return u;
}

export function imgHtml(product, cls = "") {
  return `<img src="${esc(imgUrl(product.imagen))}" alt="${esc(product.nombre)}" class="${cls}" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-prod-img="1">`;
}

export function getVideoEmbed(url) {
  const u = String(url ?? "").trim();
  if (!u || !isSafeHttpUrl(u)) return null;

  const drive = u.match(
    /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{20,})/
  );
  if (drive) {
    return { type: "iframe", src: `https://drive.google.com/file/d/${drive[1]}/preview` };
  }

  const yt = u.match(
    /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/
  );
  if (yt) {
    return { type: "iframe", src: `https://www.youtube.com/embed/${yt[1]}?rel=0` };
  }

  if (/\.(mp4|webm|ogg)(\?|$)/i.test(u)) {
    return { type: "video", src: u };
  }

  return { type: "iframe", src: u };
}

export function computeProductPricing(product) {
  const hasVal = v => v !== undefined && v !== null && v !== "";
  const precio = Number(product.precio) || 0;
  const cantCuotas = Number(product.cantCuotas) === 5 ? 5 : 6;
  const precioFinanciado = Math.round(precio / CONFIG.financingFactor);
  const cuota3 = hasVal(product.cuota3)
    ? Number(product.cuota3)
    : Math.round(precioFinanciado / 3);
  const cuotaLarga = hasVal(product.cuotaLarga)
    ? Number(product.cuotaLarga)
    : Math.round(precioFinanciado / cantCuotas);

  return { precio, cantCuotas, cuota3, cuotaLarga };
}

export function bindImages(root) {
  if (!root) return;
  root.querySelectorAll("img[data-prod-img]").forEach(img => {
    const markLoaded = () => img.parentElement?.classList.add("loaded");

    if (img.complete && img.naturalWidth > 0) {
      markLoaded();
    } else {
      img.addEventListener("load", markLoaded, { once: true });
    }

    img.addEventListener("error", () => {
      if (img.dataset.fallbackApplied !== "1") {
        img.dataset.fallbackApplied = "1";
        img.src = CONFIG.placeholderImg;
      } else {
        markLoaded();
      }
    });
  });
}

let toastTimer = null;
export function showToast(message) {
  const el = document.getElementById("appToast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2000);
}

export function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add("open");
  el.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
}

export function closeModal(id) {
  const el = document.getElementById(id);
  if (!el || !el.classList.contains("open")) return;
  el.classList.remove("open");
  el.setAttribute("aria-hidden", "true");
  el.dispatchEvent(new CustomEvent("modal:closed"));
  if (!document.querySelector(".app-modal.open, .mobile-drawer.open")) {
    document.body.classList.remove("modal-open");
  }
}

export function closeAllModals() {
  document.querySelectorAll(".app-modal.open, .mobile-drawer.open").forEach(el => {
    el.classList.remove("open");
    el.setAttribute("aria-hidden", "true");
    el.dispatchEvent(new CustomEvent("modal:closed"));
  });
  document.body.classList.remove("modal-open");
}

export function openWhatsApp(message) {
  const url = `https://wa.me/${CONFIG.whatsappPhone}?text=${encodeURIComponent(message)}`;
  window.open(url, "_blank", "noopener,noreferrer");
}

export const storage = {
  get(key, fallback = null) {
    try {
      const val = localStorage.getItem(key);
      return val !== null ? val : fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Ignora errores de almacenamiento restringido
    }
  },
};

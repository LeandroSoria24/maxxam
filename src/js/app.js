import { CONFIG } from "./config.js";
import { state } from "./state.js";
import { closeAllModals, closeModal, openModal, openWhatsApp } from "./utils.js";
import { fetchCatalogData } from "./sheets.js";
import {
  applyInlineSchedule,
  applySheetSchedule,
  loadScheduleFromSheet,
  renderSchedule,
  updateOpenStatus,
} from "./schedule.js";
import { initCart } from "./cart.js";
import { initProductDetail } from "./product-detail.js";
import {
  initCatalog,
  onDataLoaded,
  renderLoadError,
  renderSkeleton,
  updateCardBadges,
} from "./catalog.js";

function setupMapLinks() {
  const q = encodeURIComponent(CONFIG.storeAddress);
  const mapFrame = document.getElementById("storeMapFrame");
  const btnDir = document.getElementById("btnDirections");
  const btnOpen = document.getElementById("btnOpenMaps");
  const year = document.getElementById("year");

  if (mapFrame) mapFrame.src = `https://maps.google.com/maps?q=${q}&z=17&hl=es&output=embed`;
  if (btnDir) btnDir.href = `https://www.google.com/maps/dir/?api=1&destination=${q}`;
  if (btnOpen) btnOpen.href = `https://www.google.com/maps/search/?api=1&query=${q}`;
  if (year) year.textContent = String(new Date().getFullYear());
}

function contactWhatsApp() {
  openWhatsApp(`¡Hola ${CONFIG.brandName}! Quería hacer una consulta.`);
}

async function loadCatalog(silent = false, manual = false) {
  if (state.isSyncing) return;
  state.isSyncing = true;

  const btn = document.getElementById("refreshBtn");
  btn?.classList.add("spin");

  try {
    const { products, inlineHours, schedule } = await fetchCatalogData();
    if (schedule) applySheetSchedule(schedule);
    else if (inlineHours.length) applyInlineSchedule(inlineHours);
    onDataLoaded(products, silent, manual);
  } catch {
    if (!silent) renderLoadError();
  } finally {
    state.isSyncing = false;
    state.lastSyncAt = Date.now();
    btn?.classList.remove("spin");
  }
}

function setupModalsAndNavigation() {
  document.addEventListener("click", e => {
    const openTarget = e.target.closest("[data-open-modal]");
    if (openTarget) {
      openModal(openTarget.dataset.openModal);
      return;
    }

    const closeTarget = e.target.closest("[data-close-modal]");
    if (closeTarget) {
      closeModal(closeTarget.dataset.closeModal);
      return;
    }

    if (e.target.classList.contains("app-modal") || e.target.classList.contains("mobile-drawer")) {
      closeModal(e.target.id);
    }
  });

  document.addEventListener("keydown", e => {
    if (e.key === "Escape") closeAllModals();
  });

  const header = document.getElementById("siteHeader");
  const onScroll = () => header?.classList.toggle("scrolled", window.scrollY > 8);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  document.getElementById("refreshBtn")?.addEventListener("click", () => {
    loadCatalog(true, true);
    loadScheduleFromSheet();
  });

  ["headerWaBtn", "heroWaBtn", "sidebarWaBtn", "visitWaBtn", "drawerWaBtn", "footerWaLink"].forEach(id => {
    document.getElementById(id)?.addEventListener("click", e => {
      if (e.currentTarget.tagName === "A") e.preventDefault();
      contactWhatsApp();
    });
  });

  document.getElementById("drawerMapBtn")?.addEventListener("click", () => {
    closeModal("mobileDrawer");
    openModal("hoursModal");
  });
}

function bootstrapApp() {
  renderSkeleton();
  renderSchedule();
  setupMapLinks();

  initCart({ onCartUpdate: updateCardBadges });
  initCatalog();
  initProductDetail();
  setupModalsAndNavigation();

  loadCatalog(false);
  loadScheduleFromSheet();

  setInterval(updateOpenStatus, 60000);
  setInterval(() => {
    if (!document.hidden) {
      loadCatalog(true);
      loadScheduleFromSheet();
    }
  }, CONFIG.liveIntervalMs);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && Date.now() - state.lastSyncAt > CONFIG.visibilitySyncThresholdMs) {
      loadCatalog(true);
      loadScheduleFromSheet();
    }
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootstrapApp);
} else {
  bootstrapApp();
}

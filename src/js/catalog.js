import { CONFIG } from "./config.js";
import { state } from "./state.js";
import { addToCart, updateCartUI } from "./cart.js";
import { openProductDetail } from "./product-detail.js";
import {
  bindImages,
  closeModal,
  computeProductPricing,
  esc,
  formatNumber,
  imgHtml,
  imgUrl,
  normalize,
  pad,
  showToast,
  storage,
} from "./utils.js";

function relevanceScore(p, term) {
  const t = normalize(term);
  if (!t) return 0;
  let score = 0;
  if (p._name === t) score += 1000;
  if (p._name.startsWith(t)) score += 500;
  if (p._name.includes(t)) score += 250;
  const nameWords = p._name.split(/\s+/);
  t.split(/\s+/).forEach(w => {
    if (nameWords.some(nw => nw === w)) score += 60;
    else if (nameWords.some(nw => nw.startsWith(w))) score += 40;
    else if (p._name.includes(w)) score += 20;
    else if (normalize(p.categoria).includes(w)) score += 5;
  });
  return score;
}

function sortProducts(list, mode = state.currentSort) {
  const arr = [...list];
  const price = p => Number(p.precio) || 0;
  switch (mode) {
    case "recientes":
      return arr.sort((a, b) => b._order - a._order);
    case "precio-asc":
      return arr.sort((a, b) => price(a) - price(b) || a._order - b._order);
    case "precio-desc":
      return arr.sort((a, b) => price(b) - price(a) || a._order - b._order);
    default: {
      const isNew = p => (state.newProductIds.has(String(p.id)) ? 1 : 0);
      return arr.sort(
        (a, b) =>
          relevanceScore(b, state.searchTerm) - relevanceScore(a, state.searchTerm) ||
          isNew(b) - isNew(a) ||
          a._order - b._order
      );
    }
  }
}

function getMatches(term) {
  const t = normalize(term);
  if (!t) return [];
  const words = t.split(/\s+/);
  return sortProducts(
    state.productsList.filter(p => words.every(w => p._search.includes(w))),
    "relevancia"
  );
}

function highlight(text, term) {
  const safe = esc(text);
  const words = normalize(term).split(/\s+/).filter(Boolean);
  if (!words.length) return safe;

  const norm = normalize(text);
  const marks = new Array(text.length).fill(false);
  words.forEach(w => {
    let i = norm.indexOf(w);
    while (i !== -1) {
      for (let k = i; k < i + w.length; k++) marks[k] = true;
      i = norm.indexOf(w, i + 1);
    }
  });

  let out = "";
  let open = false;
  [...text].forEach((ch, i) => {
    if (marks[i] && !open) {
      out += "<mark>";
      open = true;
    }
    if (!marks[i] && open) {
      out += "</mark>";
      open = false;
    }
    out += esc(ch);
  });
  return out + (open ? "</mark>" : "");
}

function setSearchDropdownVisible(visible) {
  const results = document.getElementById("searchResults");
  const input = document.getElementById("searchInput");
  if (results) results.classList.toggle("show", visible);
  if (input) input.setAttribute("aria-expanded", String(visible));
}

function showSuggestions() {
  const results = document.getElementById("searchResults");
  if (!results) return;

  if (!state.searchTerm) {
    setSearchDropdownVisible(false);
    return;
  }

  const matches = getMatches(state.searchTerm);
  if (matches.length === 0) {
    results.innerHTML = `<div style="padding:14px;text-align:center;color:var(--muted);font-size:13px">No se encontraron productos para "<strong>${esc(state.searchTerm)}</strong>"</div>`;
  } else {
    results.innerHTML =
      matches
        .slice(0, 12)
        .map(
          p => `
        <div class="search-item" role="option" data-id="${esc(p.id)}">
          <img src="${esc(imgUrl(p.imagen))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-prod-img="1">
          <div class="search-item-info">
            <div class="search-item-name">${highlight(p.nombre, state.searchTerm)}</div>
            <div class="search-item-meta">${esc(p.categoria)} · <span class="search-item-price">$${formatNumber(p.precio)}</span></div>
          </div>
          <span style="color:var(--muted);font-size:12px">↗</span>
        </div>`
        )
        .join("") +
      (matches.length > 12
        ? `<div style="padding:8px;text-align:center;font-size:12px;color:var(--muted)">y ${matches.length - 12} más…</div>`
        : "");
    bindImages(results);
  }

  setSearchDropdownVisible(true);
}

function goToProduct(id) {
  setSearchDropdownVisible(false);
  document.getElementById("searchInput")?.blur();
  openProductDetail(id);
}

function buildCategoryControls() {
  const topBar = document.getElementById("headerCategories");
  const side = document.getElementById("sidebarCategories");
  const drawer = document.getElementById("drawerCategories");
  const modalGrid = document.getElementById("categoriesModalGrid");

  const countOf = c =>
    c === "todo"
      ? state.productsList.length
      : state.productsList.filter(p => p.categoria === c).length;

  const all = [
    { value: "todo", label: "Todos los productos" },
    ...state.categories.map(c => ({ value: c, label: c })),
  ];

  // Top nav: Todos + primeras 5 categorías + Más categorías (abre modal completo)
  if (topBar) {
    const visibleTop = all.slice(0, 6);
    topBar.innerHTML =
      visibleTop
        .map(
          c =>
            `<button type="button" class="nav-cat-btn ${c.value === state.currentCategory ? "active" : ""}" data-cat="${esc(c.value)}">${esc(c.value === "todo" ? "Todo el catálogo" : c.label)}</button>`
        )
        .join("") +
      (all.length > 6
        ? `<button type="button" class="nav-cat-btn nav-more-btn" id="navMoreCatsBtn" data-open-modal="categoriesModal">Más categorías <img src="./assets/icons/chevron-down.svg" alt="" width="16" height="16" style="pointer-events:none"></button>`
        : "");
  }

  const sidebarHtml = all
    .map(c => {
      const count = countOf(c.value);
      const padded = count < 10 ? pad(count) : String(count);
      return `<button type="button" class="sidebar-cat-btn ${c.value === state.currentCategory ? "active" : ""}" data-cat="${esc(c.value)}">
        <span>${esc(c.label)}</span>
        <span class="sidebar-cat-count">${padded}</span>
      </button>`;
    })
    .join("");

  if (side) side.innerHTML = sidebarHtml;
  if (drawer) drawer.innerHTML = sidebarHtml;

  if (modalGrid) {
    modalGrid.innerHTML = all
      .map(c => {
        const count = countOf(c.value);
        return `<button type="button" class="cat-modal-btn ${c.value === state.currentCategory ? "active" : ""}" data-cat="${esc(c.value)}">
          <span>${esc(c.label)}</span>
          <span class="cat-modal-count">${count}</span>
        </button>`;
      })
      .join("");
  }
}

function updateHeroFeatured() {
  const box = document.getElementById("heroFeatureCard");
  if (!box || !state.productsList.length) return;

  const featured =
    state.productsList.find(p => normalize(p.nombre).includes("g63")) ||
    state.productsList[0];

  box.dataset.featureId = String(featured.id);
  const img = document.getElementById("heroFeatureImg");
  const cat = document.getElementById("heroFeatureCat");
  const title = document.getElementById("heroFeatureTitle");
  const sub = document.getElementById("heroFeatureSub");
  const price = document.getElementById("heroFeaturePrice");
  const code = document.getElementById("heroFeatureCode");

  if (img) {
    img.src = imgUrl(featured.imagen);
    img.alt = featured.nombre;
  }
  if (cat) cat.textContent = `01 / ${(featured.categoria || "DESTACADO").toUpperCase()}`;
  if (title) title.textContent = featured.nombre;
  if (sub) sub.textContent = featured.categoria || "Disponible para retiro inmediato";
  if (price) price.textContent = `$${formatNumber(featured.precio)}`;
  if (code) code.textContent = featured.nombre.toUpperCase();
}

export function setCategory(cat, { scrollToCatalog = false } = {}) {
  state.currentCategory = cat;
  state.showAllProducts = true;

  document.querySelectorAll("[data-cat]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.cat === cat);
  });

  renderProducts();
  if (scrollToCatalog) {
    document.getElementById("catalogo")?.scrollIntoView({ behavior: "smooth" });
  }
}

export function renderSkeleton() {
  const grid = document.getElementById("productGrid");
  if (!grid) return;

  grid.innerHTML = Array.from(
    { length: 6 },
    () => `
    <div class="p-card" aria-hidden="true" style="cursor:default">
      <div class="p-media loaded"><div class="sk" style="width:100%;height:100%"></div></div>
      <div class="p-body">
        <div class="sk" style="height:10px;width:45%;margin-bottom:10px"></div>
        <div class="sk" style="height:16px;width:90%;margin-bottom:6px"></div>
        <div class="sk" style="height:16px;width:65%;margin-bottom:18px"></div>
        <div class="sk" style="height:28px;width:55%;margin-bottom:16px"></div>
        <div class="sk" style="height:34px;width:100%"></div>
      </div>
    </div>`
  ).join("");
}

export function renderLoadError() {
  const grid = document.getElementById("productGrid");
  if (!grid) return;

  grid.innerHTML = `
    <div class="error-alert" role="alert">
      <h3>No se pudo leer la hoja de cálculo</h3>
      <p style="font-size:13px;color:var(--muted)">Para ver tus productos e imágenes, tu Google Sheet tiene que estar compartido para lectura:</p>
      <ol style="font-size:13px;color:var(--muted)">
        <li>Abrí tu hoja de cálculo y tocá <strong>Compartir</strong> (arriba a la derecha).</li>
        <li>En <strong>Acceso general</strong> elegí <strong>Cualquier persona con el enlace → Lector</strong>.</li>
        <li>Guardá y recargá esta página.</li>
      </ol>
    </div>`;
}

export function renderProducts() {
  const grid = document.getElementById("productGrid");
  if (!grid) return;

  let filtered =
    state.currentCategory === "todo"
      ? state.productsList
      : state.productsList.filter(
          p => normalize(p.categoria) === normalize(state.currentCategory)
        );

  if (state.searchTerm) {
    const ids = new Set(getMatches(state.searchTerm).map(p => String(p.id)));
    filtered = filtered.filter(p => ids.has(String(p.id)));
  }

  filtered = sortProducts(filtered);

  const catHeading = document.getElementById("catalogHeadingTitle");
  const catSub = document.getElementById("catalogHeadingSub");
  if (catHeading) {
    catHeading.textContent =
      state.currentCategory === "todo" ? "Todos los productos" : state.currentCategory;
  }
  if (catSub) {
    catSub.textContent = state.searchTerm
      ? `Resultados para "${state.searchTerm}"`
      : "Tecnología, herramientas y accesorios para tu día a día.";
  }

  const shouldSlice =
    !state.showAllProducts &&
    !state.searchTerm &&
    state.currentCategory === "todo" &&
    filtered.length > CONFIG.initialShowLimit;

  const visible = shouldSlice ? filtered.slice(0, CONFIG.initialShowLimit) : filtered;

  const infoEl = document.getElementById("resultsInfo");
  if (infoEl) {
    infoEl.textContent =
      `Mostrando ${visible.length} de ${filtered.length} producto${filtered.length === 1 ? "" : "s"}` +
      (state.currentCategory !== "todo" ? ` en ${state.currentCategory}` : "");
  }

  const showAllBtn = document.getElementById("showAllProductsBtn");
  if (showAllBtn) {
    showAllBtn.classList.toggle("d-none", !shouldSlice);
    const label = showAllBtn.querySelector("span");
    if (label) label.textContent = `Ver los ${state.productsList.length} productos`;
  }

  if (visible.length === 0) {
    grid.innerHTML = `<div class="empty-state">No hay productos que coincidan con tu búsqueda.</div>`;
    return;
  }

  grid.innerHTML = visible
    .map(p => {
      const { cuota3 } = computeProductPricing(p);
      const qty = state.cart.find(c => String(c.id) === String(p.id))?.quantity || 0;

      return `
        <article class="p-card" tabindex="0" data-card-id="${esc(p.id)}">
          <div class="p-media">
            ${
              state.newProductIds.has(String(p.id))
                ? '<span class="p-badge-new">Nuevo</span>'
                : p.video
                  ? '<span class="p-badge-video">Video</span>'
                  : ""
            }
            <span class="p-badge-cart ${qty ? "show" : ""}">${qty}</span>
            ${imgHtml(p)}
          </div>
          <div class="p-body">
            <div class="p-cat-label">${esc(p.categoria || "Catálogo")}</div>
            <h3 class="p-title">${esc(p.nombre)}</h3>
            <div class="p-price">$${formatNumber(p.precio)}</div>
            <div class="p-cash-label">Contado / transferencia</div>
            <div class="p-installment">3 cuotas de $${formatNumber(cuota3)} con GO Cuotas</div>
            <button type="button" class="p-add-btn" data-add="${esc(p.id)}">
              <span>Agregar al pedido</span>
              <img src="./assets/icons/plus.svg" alt="" width="15" height="15">
            </button>
          </div>
        </article>`;
    })
    .join("");

  bindImages(grid);
}

export function updateCardBadges() {
  document.querySelectorAll("[data-card-id]").forEach(card => {
    const qty = state.cart.find(c => String(c.id) === card.dataset.cardId)?.quantity || 0;
    const badge = card.querySelector(".p-badge-cart");
    if (!badge) return;
    badge.textContent = qty;
    badge.classList.toggle("show", qty > 0);
  });
}

export function onDataLoaded(products, silent = false, manual = false) {
  const list = products || [];
  const hash = JSON.stringify(list);
  const now = new Date();
  const timeTxt = `${pad(now.getHours())}:${pad(now.getMinutes())}`;

  const liveEl = document.getElementById("liveStatus");
  if (liveEl) liveEl.textContent = `En vivo · ${timeTxt}`;

  if (silent && hash === state.lastDataHash) {
    if (manual) showToast("Catálogo al día");
    return;
  }

  let addedCount = 0;
  if (state.knownIds.size > 0) {
    list.forEach(p => {
      const idStr = String(p.id);
      if (!state.knownIds.has(idStr)) {
        state.newProductIds.add(idStr);
        addedCount++;
      }
    });
  }

  state.knownIds = new Set(list.map(p => String(p.id)));
  state.lastDataHash = hash;

  state.productsList = list.map((p, i) => ({
    ...p,
    _search: normalize(`${p.nombre} ${p.categoria}`),
    _name: normalize(p.nombre),
    _order: i,
  }));

  const book = {};
  state.productsList.forEach(p => {
    const pricing = computeProductPricing(p);
    book[String(p.id)] = Object.freeze({ id: p.id, nombre: p.nombre, ...pricing });
  });
  state.priceBook = Object.freeze(book);

  state.categories = [...new Set(state.productsList.map(p => p.categoria).filter(Boolean))];

  const searchBadge = document.getElementById("searchCountBadge");
  if (searchBadge) searchBadge.textContent = `${state.productsList.length} productos`;

  const heroStats = document.getElementById("heroStatsText");
  if (heroStats) {
    heroStats.textContent = `${state.productsList.length} PRODUCTOS  /  ${state.categories.length} CATEGORÍAS`;
  }

  updateHeroFeatured();
  buildCategoryControls();
  renderProducts();
  updateCartUI();

  if (silent) {
    showToast(
      addedCount > 0
        ? `¡${addedCount} producto${addedCount === 1 ? "" : "s"} nuevo${addedCount === 1 ? "" : "s"} agregado${addedCount === 1 ? "" : "s"}!`
        : "Catálogo actualizado"
    );
  }
}

function setupSearch() {
  const input = document.getElementById("searchInput");
  const results = document.getElementById("searchResults");
  const clear = document.getElementById("searchClear");
  if (!input || !results || !clear) return;

  let debounceTimer;

  input.addEventListener("input", () => {
    state.searchTerm = input.value.trim();
    clear.classList.toggle("visible", Boolean(state.searchTerm));
    state.activeSuggestion = -1;
    showSuggestions();
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(renderProducts, 150);
  });

  input.addEventListener("focus", showSuggestions);

  input.addEventListener("keydown", e => {
    const items = results.querySelectorAll(".search-item");
    if (e.key === "ArrowDown") {
      state.activeSuggestion = Math.min(state.activeSuggestion + 1, items.length - 1);
      e.preventDefault();
    } else if (e.key === "ArrowUp") {
      state.activeSuggestion = Math.max(state.activeSuggestion - 1, 0);
      e.preventDefault();
    } else if (e.key === "Enter") {
      if (state.activeSuggestion >= 0 && items[state.activeSuggestion]) {
        items[state.activeSuggestion].click();
      } else {
        setSearchDropdownVisible(false);
        input.blur();
      }
      return;
    } else if (e.key === "Escape") {
      setSearchDropdownVisible(false);
      return;
    }
    items.forEach((it, i) => it.classList.toggle("active", i === state.activeSuggestion));
    items[state.activeSuggestion]?.scrollIntoView({ block: "nearest" });
  });

  clear.addEventListener("click", () => {
    input.value = "";
    state.searchTerm = "";
    clear.classList.remove("visible");
    setSearchDropdownVisible(false);
    renderProducts();
    input.focus();
  });

  results.addEventListener("click", e => {
    const item = e.target.closest(".search-item");
    if (item) goToProduct(item.dataset.id);
  });

  document.addEventListener("click", e => {
    if (!e.target.closest(".search-box")) setSearchDropdownVisible(false);
  });
}

function setupSort() {
  const sel = document.getElementById("sortSelect");
  if (!sel) return;

  const saved = storage.get(CONFIG.storageKeys.sort);
  if (saved && CONFIG.allowedSorts.includes(saved)) {
    state.currentSort = saved;
    sel.value = saved;
  } else {
    sel.value = "relevancia";
    state.currentSort = "relevancia";
  }

  sel.addEventListener("change", () => {
    state.currentSort = sel.value;
    storage.set(CONFIG.storageKeys.sort, state.currentSort);
    renderProducts();
  });
}

export function initCatalog() {
  setupSearch();
  setupSort();

  document.getElementById("headerCategories")?.addEventListener("click", e => {
    if (e.target.closest("#navMoreCatsBtn")) {
      return; // manejado por data-open-modal="categoriesModal" en app.js
    }
    const btn = e.target.closest("[data-cat]");
    if (btn) setCategory(btn.dataset.cat, { scrollToCatalog: true });
  });

  document.getElementById("categoriesModalGrid")?.addEventListener("click", e => {
    const btn = e.target.closest("[data-cat]");
    if (!btn) return;
    closeModal("categoriesModal");
    setCategory(btn.dataset.cat, { scrollToCatalog: true });
  });

  document.getElementById("sidebarCategories")?.addEventListener("click", e => {
    const btn = e.target.closest("[data-cat]");
    if (btn) setCategory(btn.dataset.cat);
  });

  document.getElementById("drawerCategories")?.addEventListener("click", e => {
    const btn = e.target.closest("[data-cat]");
    if (!btn) return;
    closeModal("mobileDrawer");
    setCategory(btn.dataset.cat, { scrollToCatalog: true });
  });

  document.getElementById("showAllProductsBtn")?.addEventListener("click", () => {
    state.showAllProducts = true;
    renderProducts();
  });

  document.getElementById("heroFeatureCard")?.addEventListener("click", e => {
    const id = e.currentTarget.dataset.featureId;
    if (id) openProductDetail(id);
  });

  const grid = document.getElementById("productGrid");
  if (grid) {
    grid.addEventListener("click", e => {
      const addBtn = e.target.closest("[data-add]");
      if (addBtn) {
        e.stopPropagation();
        addToCart(addBtn.dataset.add);
        addBtn.classList.add("added");
        const label = addBtn.querySelector("span");
        if (label) label.textContent = "Agregado ✓";
        clearTimeout(addBtn._resetTimer);
        addBtn._resetTimer = setTimeout(() => {
          addBtn.classList.remove("added");
          if (label) label.textContent = "Agregar al pedido";
        }, 1200);
        return;
      }

      const card = e.target.closest("[data-card-id]");
      if (card) openProductDetail(card.dataset.cardId);
    });

    grid.addEventListener("keydown", e => {
      if (e.key !== "Enter" && e.key !== " ") return;
      if (e.target.closest("[data-add]")) return;
      const card = e.target.closest("[data-card-id]");
      if (card) {
        e.preventDefault();
        openProductDetail(card.dataset.cardId);
      }
    });
  }
}

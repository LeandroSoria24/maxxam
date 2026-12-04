import { CONFIG } from "./config.js";
import { state } from "./state.js";
import {
  bindImages,
  computeProductPricing,
  esc,
  formatNumber,
  imgHtml,
  openWhatsApp,
  showToast,
  storage,
} from "./utils.js";

let onCartUpdateCallback = null;

function saveCart() {
  const compact = state.cart.map(i => ({ id: i.id, quantity: i.quantity }));
  storage.set(CONFIG.storageKeys.cart, JSON.stringify(compact));
}

export function loadCart() {
  try {
    const raw = JSON.parse(storage.get(CONFIG.storageKeys.cart, "[]"));
    state.savedCart = Array.isArray(raw) ? raw : [];
  } catch {
    state.savedCart = [];
  }
}

export function computeCartTotals() {
  let totalItems = 0;
  let totalPrice = 0;
  let goCuotaSum = 0;
  let naranjaTotal = 0;
  const naranjaGroups = {};

  state.cart.forEach(item => {
    const real = state.priceBook[String(item.id)];
    const pricing = real || computeProductPricing(item);
    const qty = item.quantity;

    totalItems += qty;
    totalPrice += pricing.precio * qty;
    goCuotaSum += pricing.cuota3 * qty;
    naranjaTotal += pricing.cuotaLarga * pricing.cantCuotas * qty;
    naranjaGroups[pricing.cantCuotas] =
      (naranjaGroups[pricing.cantCuotas] || 0) + pricing.cuotaLarga * qty;
  });

  const goTotal = goCuotaSum * 3;
  const groupKeys = Object.keys(naranjaGroups).sort();

  let naranjaLabel = "6 de $0 (Total $0)";
  let naranjaWaLabel = "6 cuotas de $0 (Total $0)";

  if (state.cart.length > 0) {
    if (groupKeys.length === 1) {
      const k = groupKeys[0];
      naranjaLabel = `${k} de $${formatNumber(naranjaGroups[k])} (Total $${formatNumber(naranjaTotal)})`;
      naranjaWaLabel = `${k} cuotas de $${formatNumber(naranjaGroups[k])} (Total $${formatNumber(naranjaTotal)})`;
    } else {
      const parts = groupKeys.map(k => `${k} de $${formatNumber(naranjaGroups[k])}`);
      const joined = `${parts.join(" + ")} (Total $${formatNumber(naranjaTotal)})`;
      naranjaLabel = joined;
      naranjaWaLabel = joined;
    }
  }

  return { totalItems, totalPrice, goCuotaSum, goTotal, naranjaLabel, naranjaWaLabel };
}

export function addToCart(id, qty = 1) {
  const q = Math.max(1, Math.min(CONFIG.maxCartItemQty, Math.floor(Number(qty) || 1)));
  const prod = state.productsList.find(p => String(p.id) === String(id));
  const real = state.priceBook[String(id)];
  if (!prod || !real) return;

  const existing = state.cart.find(item => String(item.id) === String(id));
  if (existing) {
    existing.quantity = Math.min(CONFIG.maxCartItemQty, existing.quantity + q);
  } else {
    state.cart.push({
      id: prod.id,
      nombre: real.nombre,
      precio: real.precio,
      imagen: prod.imagen,
      quantity: q,
    });
  }

  updateCartUI();
  showToast(
    q > 1
      ? `${q}x ${real.nombre} agregados al pedido`
      : `${real.nombre} agregado al pedido`
  );
}

export function changeQty(index, delta) {
  if (!state.cart[index]) return;
  state.cart[index].quantity += delta;
  if (state.cart[index].quantity <= 0) state.cart.splice(index, 1);
  updateCartUI();
}

export function removeFromCart(index) {
  if (!state.cart[index]) return;
  state.cart.splice(index, 1);
  updateCartUI();
}

export function clearCart() {
  state.cart = [];
  updateCartUI();
}

export function updateCartUI() {
  if (state.savedCart && state.productsList.length) {
    state.savedCart.forEach(s => {
      const p = state.productsList.find(x => String(x.id) === String(s.id));
      const real = state.priceBook[String(s.id)];
      const q = Math.max(1, Math.min(CONFIG.maxCartItemQty, Math.floor(Number(s.quantity) || 1)));
      if (p && real && !state.cart.some(c => String(c.id) === String(s.id))) {
        state.cart.push({
          id: p.id,
          nombre: real.nombre,
          precio: real.precio,
          imagen: p.imagen,
          quantity: q,
        });
      }
    });
    state.savedCart = null;
  }

  state.cart.forEach(item => {
    const real = state.priceBook[String(item.id)];
    if (real) {
      item.precio = real.precio;
      item.nombre = real.nombre;
    }
  });

  const totals = computeCartTotals();

  const headerCartLabel = document.getElementById("headerCartLabel");
  if (headerCartLabel) headerCartLabel.textContent = `Mi pedido  /  ${totals.totalItems}`;

  const mobileBar = document.getElementById("mobileCartBar");
  const mobileSummary = document.getElementById("mobileCartSummary");
  if (mobileBar && mobileSummary) {
    mobileBar.classList.toggle("hidden", totals.totalItems === 0);
    mobileSummary.textContent = `${totals.totalItems} ${totals.totalItems === 1 ? "producto" : "productos"} · $${formatNumber(totals.totalPrice)}`;
  }

  const totalTextEl = document.getElementById("cartTotalText");
  const goTextEl = document.getElementById("cartGoText");
  const naranjaTextEl = document.getElementById("cartNaranjaText");

  if (totalTextEl) totalTextEl.textContent = `$${formatNumber(totals.totalPrice)}`;
  if (goTextEl) {
    goTextEl.textContent = `3 de $${formatNumber(totals.goCuotaSum)} (Total $${formatNumber(totals.goTotal)})`;
  }
  if (naranjaTextEl) naranjaTextEl.textContent = totals.naranjaLabel;

  if (state.productsList.length) saveCart();
  if (typeof onCartUpdateCallback === "function") onCartUpdateCallback();

  const list = document.getElementById("cartItemsList");
  if (!list) return;

  if (state.cart.length === 0) {
    list.innerHTML = `<div style="padding:36px 12px;text-align:center;color:var(--muted);font-size:14px">
      Tu pedido está vacío.<br><span style="font-size:12px">Agregá productos desde el catálogo.</span>
    </div>`;
    return;
  }

  list.innerHTML = state.cart
    .map(
      (item, index) => `
      <div class="cart-item">
        <div class="p-media loaded" style="width:60px;height:60px;padding:4px;aspect-ratio:auto;flex-shrink:0">${imgHtml(item, "cart-item-img")}</div>
        <div style="flex:1;min-width:0">
          <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:4px">
            <div style="font-size:13px;font-weight:600">${esc(item.nombre)}</div>
            <div style="font-family:var(--font-display);font-weight:700;font-size:14px;white-space:nowrap">$${formatNumber(item.precio * item.quantity)}</div>
          </div>
          <div style="font-size:12px;color:var(--muted);margin-bottom:8px">$${formatNumber(item.precio)} c/u</div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
            <div class="qty-control">
              <button type="button" data-cart-qty="${index}" data-delta="-1" aria-label="Restar">−</button>
              <span>${item.quantity}</span>
              <button type="button" data-cart-qty="${index}" data-delta="1" aria-label="Sumar">+</button>
            </div>
            <button type="button" data-cart-del="${index}" style="border:1px solid var(--border);background:#fff;color:var(--danger);border-radius:3px;padding:5px 10px;font-size:11px;font-weight:600">Eliminar</button>
          </div>
        </div>
      </div>`
    )
    .join("");

  bindImages(list);
}

export function checkoutWhatsApp() {
  if (state.cart.length === 0) {
    showToast("Tu pedido está vacío. Agregá productos primero.");
    return;
  }

  const totals = computeCartTotals();
  let msg = `¡Hola ${CONFIG.brandName}! Quiero hacer el siguiente pedido:\n\n`;

  state.cart.forEach(item => {
    const real = state.priceBook[String(item.id)];
    const unit = real ? real.precio : item.precio;
    const name = real ? real.nombre : item.nombre;
    msg += `▪ ${item.quantity}x ${name} - $${formatNumber(unit * item.quantity)}\n`;
  });

  msg += `\n*Físico / Transferencia: $${formatNumber(totals.totalPrice)}*`;
  msg += `\n*Tarjeta / GO Cuotas:* 3 cuotas de $${formatNumber(totals.goCuotaSum)} (Total $${formatNumber(totals.goTotal)})`;
  msg += `\n*Naranja:* ${totals.naranjaWaLabel}`;
  msg += `\n\n¿Me podrías confirmar disponibilidad y medio de pago?`;

  openWhatsApp(msg);
}

export function initCart({ onCartUpdate } = {}) {
  onCartUpdateCallback = onCartUpdate || null;
  loadCart();

  const list = document.getElementById("cartItemsList");
  if (list) {
    list.addEventListener("click", e => {
      const qtyBtn = e.target.closest("[data-cart-qty]");
      if (qtyBtn) {
        changeQty(Number(qtyBtn.dataset.cartQty), Number(qtyBtn.dataset.delta));
        return;
      }
      const delBtn = e.target.closest("[data-cart-del]");
      if (delBtn) {
        removeFromCart(Number(delBtn.dataset.cartDel));
      }
    });
  }

  document.getElementById("clearCartBtn")?.addEventListener("click", clearCart);
  document.getElementById("checkoutWaBtn")?.addEventListener("click", checkoutWhatsApp);

  updateCartUI();
}

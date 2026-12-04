import { CONFIG } from "./config.js";
import { normalize } from "./utils.js";

function parseGvizResponse(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Respuesta inválida de Google Sheets");
  }
  return JSON.parse(text.slice(start, end + 1));
}

async function fetchGvizTable(sheetName = "") {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CONFIG.fetchTimeoutMs);

  const params = new URLSearchParams({
    tqx: "out:json",
    _: String(Date.now()),
  });
  if (sheetName) params.set("sheet", sheetName);

  const url = `https://docs.google.com/spreadsheets/d/${CONFIG.spreadsheetId}/gviz/tq?${params.toString()}`;

  try {
    const res = await fetch(url, {
      method: "GET",
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const parsed = parseGvizResponse(text);
    return parsed?.table || null;
  } finally {
    clearTimeout(timeoutId);
  }
}

function resolveHeaders(table) {
  const rawCols = (table.cols || []).map(c => normalize(c.label || ""));
  const hasColLabels = rawCols.some(Boolean);
  if (hasColLabels) return { headers: rawCols, startRow: 0 };
  if (table.rows && table.rows.length > 0) {
    const headers = (table.rows[0].c || []).map(cell => normalize(cell ? cell.v : ""));
    return { headers, startRow: 1 };
  }
  return { headers: [], startRow: 0 };
}

function findColumnIndex(headers, aliases) {
  for (const alias of aliases) {
    const idx = headers.indexOf(normalize(alias));
    if (idx >= 0) return idx;
  }
  return -1;
}

function cellVal(row, idx) {
  if (idx < 0 || !row.c || !row.c[idx]) return "";
  const v = row.c[idx].v;
  return v !== null && v !== undefined ? v : "";
}

function cellFmt(row, idx) {
  if (idx < 0 || !row.c || !row.c[idx]) return "";
  return row.c[idx].f || row.c[idx].v || "";
}

export async function fetchCatalogData() {
  if (window.google?.script?.run) {
    try {
      const data = await new Promise((resolve, reject) => {
        window.google.script.run
          .withSuccessHandler(resolve)
          .withFailureHandler(reject)
          .getProducts();
      });
      if (Array.isArray(data)) return { products: data, inlineHours: [], schedule: null };
      if (data && Array.isArray(data.products)) {
        return { products: data.products, inlineHours: [], schedule: data.schedule || null };
      }
    } catch {
      // Fallback a Google Sheets público
    }
  }

  const table = await fetchGvizTable();
  if (!table || !table.rows) {
    throw new Error("No se encontraron filas en la hoja de cálculo");
  }

  const { headers, startRow } = resolveHeaders(table);
  const idxId = findColumnIndex(headers, ["id", "codigo", "cod", "sku", "#"]);
  const idxNombre = findColumnIndex(headers, ["nombre", "producto", "titulo", "articulo", "descripcion"]);
  const idxCategoria = findColumnIndex(headers, ["categoria", "rubro", "seccion", "tipo", "marca"]);
  const idxPrecio = findColumnIndex(headers, ["precio", "contado", "precio contado", "valor", "importe"]);
  const idxImagen = findColumnIndex(headers, ["imagen", "imagenes", "foto", "fotos", "img", "url", "link", "link imagen", "url imagen"]);
  const idxCuota3 = findColumnIndex(headers, ["cuota3", "cuota 3", "3 cuotas", "go cuotas"]);
  const idxCuotaLarga = findColumnIndex(headers, ["cuotalarga", "cuota larga", "naranja", "6 cuotas", "5 cuotas"]);
  const idxCantCuotas = findColumnIndex(headers, ["cantcuotas", "cant cuotas", "cuotas"]);
  const idxDesc = findColumnIndex(headers, ["descripcion", "detalle", "detalles", "info"]);
  const idxVideo = findColumnIndex(headers, ["video", "videos", "url video", "link video"]);
  const idxFoto2 = findColumnIndex(headers, ["foto 2", "foto2", "imagen 2", "imagen2"]);
  const idxFoto3 = findColumnIndex(headers, ["foto 3", "foto3", "imagen 3", "imagen3"]);
  const idxHorarioCol = findColumnIndex(headers, ["horario", "horarios", "hora", "horas"]);

  const products = [];
  const inlineHours = [];

  for (let i = startRow; i < table.rows.length; i++) {
    const row = table.rows[i];

    if (idxHorarioCol >= 0) {
      const h1 = String(cellFmt(row, idxHorarioCol)).trim();
      const h2 =
        !headers[idxHorarioCol + 1] && idxHorarioCol + 1 < (row.c || []).length
          ? String(cellFmt(row, idxHorarioCol + 1)).trim()
          : "";
      const combined = [h1, h2].filter(Boolean).join(" ");
      if (combined) inlineHours.push(combined);
    }

    const nombre = String(cellVal(row, idxNombre)).trim();
    if (!nombre) continue;

    const precioRaw = cellVal(row, idxPrecio);
    const precio =
      typeof precioRaw === "number"
        ? precioRaw
        : Number(String(precioRaw).replace(/[^\d.,]/g, "").replace(/\./g, "").replace(",", ".")) || 0;

    products.push({
      id: cellVal(row, idxId) !== "" ? cellVal(row, idxId) : i + 1,
      nombre,
      categoria: String(cellVal(row, idxCategoria)).trim(),
      precio,
      imagen: String(cellVal(row, idxImagen)).trim(),
      cuota3: cellVal(row, idxCuota3),
      cuotaLarga: cellVal(row, idxCuotaLarga),
      cantCuotas: cellVal(row, idxCantCuotas),
      descripcion: idxDesc >= 0 ? String(cellVal(row, idxDesc)).trim() : "",
      video: idxVideo >= 0 ? String(cellVal(row, idxVideo)).trim() : "",
      foto2: idxFoto2 >= 0 ? String(cellVal(row, idxFoto2)).trim() : "",
      foto3: idxFoto3 >= 0 ? String(cellVal(row, idxFoto3)).trim() : "",
    });
  }

  return { products, inlineHours, schedule: null };
}

export async function fetchScheduleTable() {
  try {
    const table = await fetchGvizTable(CONFIG.hoursSheetName);
    if (!table || !table.rows || !table.rows.length) return null;

    const { headers, startRow } = resolveHeaders(table);
    const idxDia = findColumnIndex(headers, ["dia", "dias", "dia de la semana"]);
    if (idxDia < 0) return null;

    return {
      rows: table.rows.slice(startRow),
      cols: {
        dia: idxDia,
        estado: findColumnIndex(headers, ["estado", "abierto", "situacion"]),
        horario: findColumnIndex(headers, ["horario", "horarios", "hora", "horas", "turno", "atencion"]),
        desde: findColumnIndex(headers, ["apertura", "desde", "abre", "inicio", "hora inicio", "apertura 1"]),
        hasta: findColumnIndex(headers, ["cierre", "hasta", "cierra", "fin", "hora fin", "cierre 1"]),
        desde2: findColumnIndex(headers, ["apertura 2", "desde 2", "abre 2", "tarde desde"]),
        hasta2: findColumnIndex(headers, ["cierre 2", "hasta 2", "cierra 2", "tarde hasta"]),
      },
      cellVal,
      cellFmt,
    };
  } catch {
    return null;
  }
}

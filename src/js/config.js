export const CONFIG = Object.freeze({
  brandName: "Dumps Catamarca",
  whatsappPhone: "5493834884042",
  whatsappChannelUrl: "https://whatsapp.com/channel/0029Vb939bw60eBhRfi4EB1i",
  spreadsheetId: "1EigHm0Gsk_xQhLKUzDveYILTke3j1Ye_unfrJddrxLs",
  hoursSheetName: "Horarios",
  timezone: "America/Argentina/Buenos_Aires",
  placeholderImg: "https://placehold.co/400x400/fafafa/646a75?text=Sin+imagen",
  storeAddress: "Juan José Paso 76, K4700 San Fernando del Valle de Catamarca, Catamarca",
  financingFactor: 0.85,
  liveIntervalMs: 30000,
  visibilitySyncThresholdMs: 15000,
  fetchTimeoutMs: 10000,
  maxCartItemQty: 999,
  initialShowLimit: 6,
  storageKeys: Object.freeze({
    cart: "cart_v1",
    sort: "sort_v1",
  }),
  allowedSorts: Object.freeze(["relevancia", "recientes", "precio-asc", "precio-desc"]),
  dayNames: Object.freeze([
    "Domingo",
    "Lunes",
    "Martes",
    "Miércoles",
    "Jueves",
    "Viernes",
    "Sábado",
  ]),
  defaultSchedule: Object.freeze({
    0: [[960, 1290]],
    1: [[960, 1290]],
    2: [[960, 1290]],
    3: [[960, 1290]],
    4: [[960, 1290]],
    5: [[960, 1290]],
    6: [[960, 1290]],
  }),
});

export function cloneDefaultSchedule() {
  const copy = {};
  for (let d = 0; d < 7; d++) {
    copy[d] = CONFIG.defaultSchedule[d].map(([a, b]) => [a, b]);
  }
  return copy;
}

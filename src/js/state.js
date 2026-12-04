import { cloneDefaultSchedule } from "./config.js";

export const state = {
  productsList: [],
  priceBook: Object.freeze({}),
  categories: [],
  cart: [],
  savedCart: null,

  currentCategory: "todo",
  currentSort: "relevancia",
  searchTerm: "",
  activeSuggestion: -1,
  showAllProducts: false,

  lastDataHash: "",
  knownIds: new Set(),
  newProductIds: new Set(),
  isSyncing: false,
  lastSyncAt: 0,

  schedule: cloneDefaultSchedule(),
  lastScheduleHash: "",
  hasDedicatedHoursTab: false,
};

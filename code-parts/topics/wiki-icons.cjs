"use strict";

const icons = {
  search: '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  arrow: '<path d="m9 6 6 6-6 6"/>',
  open: '<path d="M5 19 19 5M6 5h13v13"/>',
  people: '<circle cx="9" cy="8" r="4"/><path d="M2 21v-2a7 5 0 0 1 14 0v2m1-17a4 4 0 0 1 0 8m1 3q4 1 4 5v1"/>',
  trophy: '<path d="M6 3h12v5c0 5-2.7 8-6 8S6 13 6 8zM6 5H2q0 7 6 7M18 5h4q0 7-6 7M12 16v5m-4 0h8"/>',
  sticker: '<path d="M12 2a10 10 0 1 0 0 20l10-10A10 10 0 0 0 12 2Zm0 20v-6a4 4 0 0 1 4-4h6"/><path d="M7 10a5 5 0 0 1 4-4"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  palette: '<path d="M13 21a9.5 9.5 0 1 1 8.5-10c0 5-3 5-6 5-4 0 2 5-2.5 5Z"/><circle cx="7" cy="11" r=".7"/><circle cx="11" cy="7" r=".7"/><circle cx="16" cy="9" r=".7"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.4"/>',
  layers: '<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  reset: '<path d="M3 11a9 9 0 1 1 2.5 7M3 4v7h7"/>',
  sort: '<path d="M3 6h12M3 11h9M3 16h6M18 5v15m-4-4 4 4 4-4"/>',
  price: '<path d="M3 4v8l9 9 9-9-9-9H4a1 1 0 0 0-1 1zM8 8h.3"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
};

function icon(key) {
  return `<svg class="wh-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${icons[key]}</svg>`;
}

module.exports = icon;

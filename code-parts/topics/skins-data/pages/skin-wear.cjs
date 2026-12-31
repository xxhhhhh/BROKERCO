const wears = new Map([
  ['Factory New', 'image-fn'],
  ['Minimal Wear', 'image-mw'],
  ['Field-Tested', 'image-ft'],
  ['Well-Worn', 'image-ww'],
  ['Battle-Scarred', 'image-bs'],
]);

function inventoryImage(skin, marketName) {
  const suffix = /\(([^()]+)\)\s*$/.exec(marketName);
  return (suffix && skin?.[wears.get(suffix[1])]) || skin?.image;
}

module.exports = { wears, inventoryImage };

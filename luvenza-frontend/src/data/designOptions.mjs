const legacyVisuals = {
  neck: [['off shoulder', 'offshoulder'], ['mandarin', 'mandarin'], ['peter pan', 'peterpan'], ['asymmetric', 'asymmetric'], ['sweetheart', 'sweetheart'], ['keyhole', 'keyhole'], ['halter', 'halter'], ['scoop', 'scoop'], ['square', 'square'], ['boat', 'boat'], ['high', 'high'], ['u neck', 'u'], ['v neck', 'v'], ['round', 'round']],
  sleeve: [['cold shoulder', 'coldshoulder'], ['three quarter', 'threequarter'], ['butterfly', 'butterfly'], ['flutter', 'flutter'], ['balloon', 'balloon'], ['bishop', 'bishop'], ['ruffle', 'ruffle'], ['sleeveless', 'sleeveless'], ['fitted', 'fitted'], ['puff', 'puff'], ['bell', 'bell'], ['cap', 'cap'], ['full', 'full'], ['long', 'full'], ['short', 'short']],
  fabric: [['chiffon', 'chiffon'], ['brocade', 'brocade'], ['velvet', 'velvet'], ['crepe', 'crepe'], ['satin', 'satin'], ['silk', 'silk'], ['linen', 'linen'], ['cotton', 'cotton']],
  pattern: [['paisley', 'paisley'], ['jacquard', 'jacquard'], ['check', 'checks'], ['stripe', 'stripes'], ['botanical', 'botanical'], ['floral', 'botanical'], ['dot', 'dots'], ['solid', 'solid']],
  backNeck: [['deep v', 'deepv'], ['v neck', 'v'], ['round', 'round'], ['square', 'square'], ['keyhole', 'keyhole'], ['u neck', 'u'], ['high', 'high']],
  silhouette: [['fit and flare', 'fitandflare'], ['a line', 'aline'], ['empire', 'empire'], ['princess', 'princess'], ['mermaid', 'mermaid'], ['peplum', 'peplum'], ['tiered', 'tiered'], ['wrap', 'wrap'], ['shift', 'shift'], ['relaxed', 'relaxed'], ['fitted', 'fitted'], ['flared', 'flared'], ['straight', 'straight']]
};

export function optionVisual(type, name) {
  const text = String(name || '').toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ');
  return legacyVisuals[type]?.find(([fragment]) => text.includes(fragment))?.[1];
}

const titleCase = value => String(value || '').replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
export function normalizeDesignChoices(source = {}) {
  const aliases = { color: ['colour'], neck: ['neckline'], sleeve: ['sleeves'], backNeck: ['backNeckline', 'back_neck'], pattern: ['print'], silhouette: ['shape'] };
  const normalized = {};
  for (const [key, value] of Object.entries(source || {})) {
    const canonicalKey = Object.keys(aliases).find(target => aliases[target].includes(key)) || key;
    if (['schemaVersion', 'notes', 'measurementId'].includes(canonicalKey)) { normalized[canonicalKey] = value; continue; }
    if (value == null) continue;
    const item = typeof value === 'string' || typeof value === 'number' ? { name: String(value) } : value;
    const name = item.name || item.label || item.value || item.visual || '';
    const visual = item.visual || optionVisual(canonicalKey, name);
    normalized[canonicalKey] = { ...item, name: String(name || titleCase(visual)), ...(visual ? { visual } : {}) };
    if (canonicalKey === 'color' && !/^#[\da-f]{6}$/i.test(item.hex || '')) normalized[canonicalKey].hex = colourFor(name);
  }
  const sleeve = normalized.sleeve?.visual;
  if (sleeve === 'threequarter') normalized.sleeveLength = { name: 'Three-quarter', visual: 'threequarter' };
  else if (['full', 'bishop', 'bell', 'balloon'].includes(sleeve) && ['short', 'threequarter'].includes(normalized.sleeveLength?.visual)) normalized.sleeveLength = { name: 'Full', visual: 'full' };
  return normalized;
}

export function colourFor(name) {
  const text = String(name || '').toLowerCase();
  if (/antique gold|gold|marigold|mustard/.test(text)) return '#b08d57';
  if (/ivory|white|cream|oat/.test(text)) return '#e9dfcc';
  if (/ruby|red/.test(text)) return '#b72d37';
  if (/blue|navy|midnight/.test(text)) return '#2f3548';
  if (/green|sage/.test(text)) return '#8e9b7c';
  if (/pink|rose/.test(text)) return '#c897a1';
  if (/sand/.test(text)) return '#d6cdb9';
  return '#632940';
}

export function buildDesignChoices(components = [], product, schema) {
  if (!schema?.fields || !schema?.options) return {};
  const published = components.filter(item => item.isAvailable !== false &&
    !/integration|fixture|synthetic|demo/i.test([item.name, item.description].join(' ')));
  return Object.fromEntries(schema.fields.map(({ key }) => {
    const canonical = schema.options[key] || [];
    const visuals = new Set(canonical.map(option => option.visual));
    const custom = published.filter(item => item.type === key).map(item => ({
      componentId: item._id, name: item.name, description: item.description,
      visual: optionVisual(key, item.name), ...(key === 'color' ? { hex: colourFor(item.name) } : {})
    })).filter(item => visuals.has(item.visual));
    const productColours = key === 'color' ? (product?.colors || []).filter(item => /^#[\da-f]{6}$/i.test(item.hex || '')) : [];
    const candidates = [...productColours, ...custom, ...canonical];
    const seen = new Set();
    const selected = candidates.filter(option => {
      const name = String(option.name || '').toLowerCase();
      if (seen.has(name)) return false;
      if (key === 'fabric' && product?.supportedFabrics?.length && !product.supportedFabrics.includes(option.visual)) return false;
      seen.add(name); return true;
    });
    return [key, selected];
  }));
}

export function persistedDesignOptions(choices, notes) {
  return {
    schemaVersion: 2,
    ...Object.fromEntries(Object.entries(choices).filter(([, value]) => value).map(([key, value]) => [key, {
      name: value.name,
      ...(value.componentId ? { componentId: value.componentId } : {}),
      ...(value.visual ? { visual: value.visual } : {}),
      ...(value.hex ? { hex: value.hex } : {})
    }])),
    notes: String(notes || '').trim()
  };
}

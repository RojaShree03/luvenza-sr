export const designFields = [
  { key: 'fabric', title: 'The fabric', subtitle: 'Choose the feel of your piece.' },
  { key: 'color', title: 'Your colour', subtitle: 'A shade that feels like you.' },
  { key: 'neck', title: 'The neckline', subtitle: 'Frame your silhouette.' },
  { key: 'sleeve', title: 'Sleeve story', subtitle: 'Find your finishing shape.' },
  { key: 'pattern', title: 'A little character', subtitle: 'Make your mark, subtly.' },
  { key: 'embellishment', title: 'Finishing touches', subtitle: 'The details make the difference.' },
  { key: 'buttons', title: 'Buttons', subtitle: 'Choose the fastening finish.' },
  { key: 'length', title: 'The length', subtitle: 'An illustrative length preference.' }
];

export const localDesignOptions = {
  fabric: [{ name: 'Linen', visual: 'linen', description: 'Natural, woven texture' }, { name: 'Cotton', visual: 'cotton', description: 'Soft, matte structure' }, { name: 'Satin', visual: 'satin', description: 'Fluid, luminous sheen' }, { name: 'Silk', visual: 'silk', description: 'Soft, refined lustre' }, { name: 'Velvet', visual: 'velvet', description: 'Deep, plush surface' }, { name: 'Crepe', visual: 'crepe', description: 'Fine, softly textured drape' }],
  color: [{ name: 'Burgundy', hex: '#632940' }, { name: 'Ivory', hex: '#e9dfcc' }, { name: 'Rose', hex: '#c897a1' }, { name: 'Sage', hex: '#8e9b7c' }, { name: 'Midnight', hex: '#2f3548' }, { name: 'Chocolate', hex: '#6b4a3e' }],
  neck: [{ name: 'Round neck', visual: 'round' }, { name: 'V neck', visual: 'v' }, { name: 'Square neck', visual: 'square' }],
  sleeve: [
    { name: 'Sleeveless', visual: 'sleeveless' },
    { name: 'Cap sleeves', visual: 'cap' },
    { name: 'Short sleeves', visual: 'short' },
    { name: 'Fitted sleeves', visual: 'fitted' },
    { name: 'Puff sleeves', visual: 'puff' },
    { name: 'Bell sleeves', visual: 'bell' },
    { name: 'Long sleeves', visual: 'long' }
  ],
  pattern: [{ name: 'Solid', visual: 'solid' }, { name: 'Fine stripes', visual: 'stripes' }, { name: 'Botanical', visual: 'botanical' }],
  embellishment: [{ name: 'Minimal', visual: 'minimal' }, { name: 'Pearl detail', visual: 'pearls' }, { name: 'Floral embroidery', visual: 'embroidery' }],
  buttons: [{ name: 'No buttons', visual: 'none' }, { name: 'Ivory buttons', visual: 'ivory' }, { name: 'Antique gold', visual: 'gold' }],
  length: [{ name: 'Short', visual: 'short' }, { name: 'Midi', visual: 'midi' }, { name: 'Long', visual: 'long' }]
};

export function optionVisual(type, name) {
  const text = String(name || '').toLowerCase();
  const options = localDesignOptions[type] || [];
  return options.find(option => option.name.toLowerCase() === text)?.visual ||
    (type === 'neck' ? (/square/.test(text) ? 'square' : /v[- ]?neck/.test(text) ? 'v' : /round|crew/.test(text) ? 'round' : undefined) :
      type === 'sleeve' ? (/sleeveless|no sleeve/.test(text) ? 'sleeveless' : /puff|bishop|gather/.test(text) ? 'puff' : /bell|flare/.test(text) ? 'bell' : /cap/.test(text) ? 'cap' : /fitted|slim/.test(text) ? 'fitted' : /long|full/.test(text) ? 'long' : /short/.test(text) ? 'short' : undefined) :
      type === 'fabric' ? (/satin/.test(text) ? 'satin' : /silk/.test(text) ? 'silk' : /velvet/.test(text) ? 'velvet' : /crepe|crêpe/.test(text) ? 'crepe' : /linen/.test(text) ? 'linen' : /cotton/.test(text) ? 'cotton' : undefined) :
      type === 'pattern' ? (/stripe/.test(text) ? 'stripes' : /floral|botanical/.test(text) ? 'botanical' : 'solid') :
      type === 'embellishment' ? (/pearl/.test(text) ? 'pearls' : /embroider/.test(text) ? 'embroidery' : 'minimal') :
      type === 'buttons' ? (/gold|brass/.test(text) ? 'gold' : /ivory|pearl/.test(text) ? 'ivory' : 'none') :
      type === 'length' ? (/short|mini|crop/.test(text) ? 'short' : /long|maxi|full/.test(text) ? 'long' : /midi|knee|calf|regular/.test(text) ? 'midi' : undefined) : undefined);
}

export function colourFor(name) {
  const text = String(name || '').toLowerCase();
  const exact = localDesignOptions.color.find(option => option.name.toLowerCase() === text);
  if (exact) return exact.hex;
  if (/black/.test(text)) return '#292328';
  if (/white|cream/.test(text)) return '#eee5d7';
  if (/blue|navy/.test(text)) return '#354f6a';
  if (/green/.test(text)) return '#839478';
  if (/pink/.test(text)) return '#c897a1';
  if (/red|plum|wine/.test(text)) return '#632940';
  return '#8f7482';
}

export function buildDesignChoices(components = [], product) {
  const published = components.filter(item => item.isAvailable !== false && !/integration|fixture|synthetic|demo/i.test([item.name, item.description].join(' ')));
  return Object.fromEntries(designFields.map(({ key }) => {
    let options = published.filter(item => item.type === key).map(item => ({
      componentId: item._id, name: item.name, description: item.description,
      visual: optionVisual(key, item.name), ...(key === 'color' ? { hex: colourFor(item.name) } : {})
    })).filter(item => key === 'color' ? /^#[\da-f]{6}$/i.test(item.hex || '') : Boolean(item.visual));
    if (!options.length) options = localDesignOptions[key];
    if (key === 'color') {
      const palette = [...(product?.colors || []).map(item => ({ name: item.name, hex: item.hex })), ...options, ...localDesignOptions.color];
      const seen = new Set();
      options = palette.filter(item => {
        const name = item.name.trim().toLowerCase();
        if (seen.has(name)) return false;
        seen.add(name); return true;
      });
    }
    return [key, options];
  }));
}

export function persistedDesignOptions(choices, notes) {
  return { ...Object.fromEntries(Object.entries(choices).filter(([, value]) => value).map(([key, value]) => [key, {
    name: value.name, ...(value.componentId ? { componentId: value.componentId } : {}),
    ...(value.visual ? { visual: value.visual } : {}), ...(value.hex ? { hex: value.hex } : {})
  }])), notes: notes.trim() };
}

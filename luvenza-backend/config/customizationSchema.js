'use strict';

const fields = [
    ['fabric', 'Fabric', 'Choose the drape and feel.'],
    ['color', 'Colour', 'Set the tone of your piece.'],
    ['neck', 'Front neckline', 'Shape the front opening.'],
    ['backNeck', 'Back neckline', 'Finish the back view.'],
    ['sleeve', 'Sleeve design', 'Choose the sleeve shape.'],
    ['sleeveLength', 'Sleeve length', 'Set the sleeve proportion.'],
    ['pattern', 'Pattern', 'Add a print or woven motif.'],
    ['texture', 'Texture', 'Choose the surface detail.'],
    ['silhouette', 'Silhouette', 'Shape the garment.'],
    ['waistline', 'Waistline', 'Place the waist seam.'],
    ['hemline', 'Hemline', 'Finish the lower edge.'],
    ['length', 'Garment length', 'Choose the overall proportion.'],
    ['embellishment', 'Embellishment', 'Add a considered detail.'],
    ['buttons', 'Button finish', 'Select the visible buttons.'],
    ['closure', 'Closure', 'Choose how the garment fastens.'],
    ['pockets', 'Pockets', 'Add practical detail.']
].map(([key, title, subtitle]) => ({ key, title, subtitle }));

const choices = values => values.map(([name, visual]) => ({ name, visual }));
const options = {
    fabric: choices([['Linen', 'linen'], ['Cotton', 'cotton'], ['Satin', 'satin'], ['Silk', 'silk'], ['Velvet', 'velvet'], ['Crepe', 'crepe'], ['Chiffon', 'chiffon'], ['Brocade', 'brocade']]),
    color: [
        ['Burgundy', '#632940'], ['Ivory', '#e9dfcc'], ['Rose', '#c897a1'], ['Sage', '#8e9b7c'],
        ['Midnight', '#2f3548'], ['Chocolate', '#6b4a3e'], ['Ruby', '#b72d37'], ['Sand', '#d6cdb9'],
        ['Marigold', '#cf8e35'], ['Emerald', '#3f765e']
    ].map(([name, hex]) => ({ name, hex })),
    neck: choices([
        ['Round neck', 'round'], ['V-neck', 'v'], ['U-neck', 'u'], ['Square neck', 'square'],
        ['Sweetheart', 'sweetheart'], ['Boat neck', 'boat'], ['Halter', 'halter'], ['Scoop neck', 'scoop'],
        ['Keyhole', 'keyhole'], ['Off-shoulder', 'offshoulder'], ['High neck', 'high'],
        ['Mandarin collar', 'mandarin'], ['Peter Pan collar', 'peterpan'], ['Asymmetric neckline', 'asymmetric']
    ]),
    backNeck: choices([
        ['High back', 'high'], ['Round back', 'round'], ['V back', 'v'], ['Scoop back', 'scoop'],
        ['Square back', 'square'], ['Keyhole back', 'keyhole'], ['Deep V back', 'deepv']
    ]),
    sleeve: choices([
        ['Sleeveless', 'sleeveless'], ['Cap sleeves', 'cap'], ['Short sleeves', 'short'],
        ['Fitted sleeves', 'fitted'], ['Puff sleeves', 'puff'], ['Bell sleeves', 'bell'],
        ['Butterfly sleeves', 'butterfly'], ['Flutter sleeves', 'flutter'], ['Balloon sleeves', 'balloon'],
        ['Bishop sleeves', 'bishop'], ['Cold shoulder', 'coldshoulder'], ['Ruffle sleeves', 'ruffle'],
        ['Three-quarter sleeves', 'threequarter'], ['Full sleeves', 'full']
    ]),
    sleeveLength: choices([['No sleeve', 'none'], ['Short', 'short'], ['Three-quarter', 'threequarter'], ['Full', 'full']]),
    pattern: choices([['Solid', 'solid'], ['Fine stripes', 'stripes'], ['Botanical', 'botanical'], ['Polka dots', 'dots'], ['Paisley', 'paisley'], ['Checks', 'checks'], ['Jacquard', 'jacquard']]),
    texture: choices([['Smooth', 'smooth'], ['Woven', 'woven'], ['Ribbed', 'ribbed'], ['Pleated', 'pleated']]),
    silhouette: choices([
        ['A-line', 'aline'], ['Fit and flare', 'fitandflare'], ['Empire waist', 'empire'], ['Wrap', 'wrap'],
        ['Tiered', 'tiered'], ['Princess cut', 'princess'], ['Shift', 'shift'], ['Peplum', 'peplum'],
        ['Mermaid', 'mermaid'], ['Straight', 'straight'], ['Relaxed', 'relaxed'], ['Fitted', 'fitted'],
        ['Flared', 'flared']
    ]),
    waistline: choices([['Natural waist', 'natural'], ['Empire waist', 'empire'], ['Dropped waist', 'dropped'], ['Belted waist', 'belted']]),
    hemline: choices([['Straight hem', 'straight'], ['Curved hem', 'curved'], ['Asymmetric hem', 'asymmetric'], ['Ruffled hem', 'ruffled'], ['Scalloped hem', 'scalloped'], ['Cuffed hem', 'cuffed']]),
    length: choices([['Short', 'short'], ['Midi', 'midi'], ['Long', 'long']]),
    embellishment: choices([['Minimal', 'minimal'], ['Embroidery', 'embroidery'], ['Lace', 'lace'], ['Beads', 'beads'], ['Sequins', 'sequins'], ['Ruffles', 'ruffles'], ['Pearl detail', 'pearls']]),
    buttons: choices([['No buttons', 'none'], ['Ivory buttons', 'ivory'], ['Antique gold', 'gold'], ['Fabric-covered', 'fabric']]),
    closure: choices([['No visible closure', 'none'], ['Button front', 'buttons'], ['Concealed zipper', 'zipper'], ['Tie-up', 'tieup']]),
    pockets: choices([['No pockets', 'none'], ['Side pockets', 'side'], ['Patch pockets', 'patch']])
};

const categoryFields = {
    dress: fields.map(field => field.key),
    top: fields.map(field => field.key),
    trousers: ['fabric', 'color', 'pattern', 'texture', 'silhouette', 'waistline', 'hemline', 'length', 'embellishment', 'buttons', 'closure', 'pockets'],
    'co-ord': fields.map(field => field.key)
};
const silhouettes = {
    dress: ['aline', 'fitandflare', 'empire', 'wrap', 'tiered', 'princess', 'shift', 'peplum', 'mermaid', 'straight', 'relaxed', 'fitted', 'flared'],
    top: ['wrap', 'peplum', 'shift', 'straight', 'relaxed', 'fitted', 'flared'],
    trousers: ['straight', 'relaxed', 'fitted', 'flared'],
    'co-ord': ['straight', 'relaxed', 'fitted', 'flared', 'wrap', 'peplum']
};

function schemaForCategory(category = 'dress') {
    const selected = typeof category === 'string' && Object.hasOwn(categoryFields, category) ? category : 'dress';
    const activeFields = fields.filter(field => categoryFields[selected].includes(field.key));
    return {
        version: 2,
        category: selected,
        fields: activeFields,
        options: Object.fromEntries(activeFields.map(field => [field.key,
            field.key === 'silhouette'
                ? options.silhouette.filter(option => silhouettes[selected].includes(option.visual))
                : field.key === 'hemline' && selected === 'trousers'
                    ? options.hemline.filter(option => ['straight', 'cuffed'].includes(option.visual))
                    : options[field.key]
        ]))
    };
}

function validateDesignOptions(designOptions, product) {
    if (!designOptions || typeof designOptions !== 'object' || Array.isArray(designOptions)) {
        return 'Design options must be an object';
    }
    const schema = schemaForCategory(product?.category);
    const selected = {};
    for (const [key, value] of Object.entries(designOptions)) {
        if (key === 'notes') {
            if (typeof value !== 'string' || value.length > 1200) return 'Design notes are invalid';
            continue;
        }
        if (key === 'schemaVersion') {
            if (value !== 2) return 'Design schema version is unsupported';
            continue;
        }
        if (!Object.hasOwn(schema.options, key)) return `Unsupported ${key} option for ${schema.category}`;
        if (!value || typeof value !== 'object' || Array.isArray(value)
            || typeof value.name !== 'string' || value.name.length > 100) return `Invalid ${key} selection`;
        if (Object.keys(value).some(field => !['name', 'visual', 'hex', 'componentId'].includes(field))) {
            return `Invalid ${key} selection`;
        }
        if (key === 'color') {
            const palette = [...(product?.colors || []), ...options.color];
            if (!palette.some(option => option.name === value.name && typeof option.hex === 'string'
                && typeof value.hex === 'string' && option.hex.toLowerCase() === value.hex.toLowerCase())
                && !(value.componentId && /^#[0-9a-f]{6}$/i.test(value.hex || ''))) {
                return 'Unsupported colour selection';
            }
        } else if (!schema.options[key].some(option => option.visual === value.visual && option.name === value.name)
            && !(value.componentId && schema.options[key].some(option => option.visual === value.visual))) {
            return `Unsupported ${key} selection`;
        }
        selected[key] = value.visual;
    }
    if (selected.fabric && product?.supportedFabrics?.length
        && !product.supportedFabrics.includes(selected.fabric)) return 'Fabric is unavailable for this product';
    if (selected.sleeve === 'sleeveless' && selected.sleeveLength && selected.sleeveLength !== 'none') {
        return 'Sleeveless designs cannot have a sleeve length';
    }
    if (selected.sleeve && selected.sleeve !== 'sleeveless' && selected.sleeveLength === 'none') {
        return 'A sleeve length is required for this sleeve design';
    }
    if (['cap', 'short'].includes(selected.sleeve) && ['threequarter', 'full'].includes(selected.sleeveLength)) {
        return 'This sleeve design does not support a long sleeve length';
    }
    return null;
}

module.exports = { fields, options, categoryFields, schemaForCategory, validateDesignOptions };

import { photoError } from './tryOnAssets.mjs';

// The studio SVG is redrawn without its hanger, labels or grid for flat-lay inference.
// This is a visual approximation of saved preferences, not a manufacturing pattern.
export async function renderGarmentPhoto(svg) {
  if (!(svg instanceof SVGSVGElement) || svg.getAttribute('data-garment-source') !== 'saved-design') {
    throw new Error('The saved garment design is not ready to render.');
  }
  const width = 1024, height = 1280;
  const markup = new XMLSerializer().serializeToString(svg);
  const source = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.decoding = 'async';
    const loaded = new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('The saved design could not be rendered as an image.'));
    });
    image.src = source;
    await loaded;
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Image rendering is unavailable in this browser.');
    context.fillStyle = '#f3eee7';
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const blob = await new Promise((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('The design image could not be encoded.')), 'image/png'));
    const file = new File([blob], 'luvenza-saved-design.png', { type: 'image/png' });
    const issue = photoError(file);
    if (issue) throw new Error(issue);
    return file;
  } finally { URL.revokeObjectURL(source); }
}

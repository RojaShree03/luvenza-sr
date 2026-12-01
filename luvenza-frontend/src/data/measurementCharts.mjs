export const SIZES = ["XS", "S", "M", "L", "XL", "XXL"];

// LUVENZA demo body-size guide in centimetres, not a universal sizing standard.
// Only body circumferences are inferred from a labelled size. Lengths and height
// must come from the customer; finished garment ease is confirmed by the studio.
const bust = [80, 84, 90, 96, 102, 110];
const waist = [62, 66, 72, 78, 84, 92];
const hip = [86, 90, 96, 102, 108, 116];
const rows = fields => Object.fromEntries(SIZES.map((size, index) => [size,
  Object.fromEntries(fields.map(field => [field, { bust, waist, hip }[field][index]]))]));

export const SIZE_CHARTS = {
  tops: { label: "Tops & blouses", shortLabel: "Tops", required: ["bust", "waist"], rows: rows(["bust", "waist"]) },
  bottoms: { label: "Skirts & trousers", shortLabel: "Bottoms", required: ["waist", "hip"], rows: rows(["waist", "hip"]) },
  "one-pieces": { label: "Dresses & one-pieces", shortLabel: "Dresses", required: ["bust", "waist", "hip"], rows: rows(["bust", "waist", "hip"]) }
};

export const MEASUREMENT_FIELDS = [
  { key: "bust", label: "Bust", min: 50, max: 180, kind: "Body circumference", help: "Wrap the tape around the fullest part of your bust, level across your back. Keep it comfortably snug." },
  { key: "waist", label: "Waist", min: 40, max: 180, kind: "Body circumference", help: "Measure around your natural waist, usually the narrowest part of your torso. Breathe normally; do not pull the tape tight." },
  { key: "hip", label: "Hip", min: 50, max: 200, kind: "Body circumference", help: "With your feet together, measure around the fullest part of your hips and seat. Keep the tape parallel to the floor." },
  { key: "shoulder", label: "Shoulder width", min: 20, max: 65, kind: "Body width", help: "Across your back, measure from one shoulder tip to the other. Ask someone to help you keep the tape straight." },
  { key: "armhole", label: "Armhole", min: 15, max: 80, kind: "Body circumference", help: "Measure around the shoulder and underarm where a sleeve joins the bodice. Keep the tape comfortably loose." },
  { key: "sleeveLength", label: "Sleeve length", min: 10, max: 90, kind: "Desired garment length", help: "From your shoulder tip, measure along a slightly bent arm to where you want the sleeve to end." },
  { key: "dressLength", label: "Garment length", min: 30, max: 180, kind: "Desired garment length", help: "For a dress, measure from the high shoulder point down the front to the desired hem. For bottoms, share waist-to-hem length in your design notes." },
  { key: "height", label: "Height", min: 100, max: 230, kind: "Body height", help: "Stand barefoot against a wall, look straight ahead and measure from the floor to the top of your head." }
];

export function measurementUnitLabel(unit, short = false) {
  if (unit === "cm") return short ? "cm" : "centimetres";
  if (unit === "inches") return short ? "in" : "inches";
  return "unit not recorded";
}

export function formatMeasurement(value, unit, short = false) {
  if (value === "" || value === null || value === undefined) return "";
  const label = measurementUnitLabel(unit, short);
  return unit === "cm" || unit === "inches" ? `${value} ${label}` : `${value} (${label})`;
}

export function measurementSummary(measurements = {}) {
  const values = MEASUREMENT_FIELDS.filter(({ key }) => measurements[key] !== "" && measurements[key] !== null && measurements[key] !== undefined && Number.isFinite(Number(measurements[key])))
    .map(({ key, label }) => `${label}: ${formatMeasurement(measurements[key], measurements.unit, true)}`);
  return values.length ? values.join(" · ") : "No measurements attached";
}

export function convertValue(value, from, to) {
  if (value === "" || value === null || value === undefined) return "";
  const number = Number(value);
  if (!Number.isFinite(number)) return "";
  const result = from === to ? number : to === "inches" ? number / 2.54 : number * 2.54;
  return Math.round(result * 100) / 100;
}

export function convertMeasurements(measurements, from, to) {
  if (!['cm', 'inches'].includes(from) || !['cm', 'inches'].includes(to)) {
    return Object.fromEntries(MEASUREMENT_FIELDS.map(({ key }) => [key, measurements[key] ?? ""]));
  }
  return Object.fromEntries(MEASUREMENT_FIELDS.map(({ key }) => [key, convertValue(measurements[key], from, to)]));
}

export function standardMeasurements(category, size, unit = "cm") {
  const row = SIZE_CHARTS[category]?.rows[size];
  if (!row) return {};
  return Object.fromEntries(MEASUREMENT_FIELDS.map(({ key }) => [key,
    row[key] === undefined ? "" : convertValue(row[key], "cm", unit)]));
}

export function validateMeasurements(values, category, unit = "cm") {
  const errors = {};
  const required = SIZE_CHARTS[category]?.required || [];
  for (const field of MEASUREMENT_FIELDS) {
    const value = values[field.key];
    if (value === "" || value === undefined || value === null) {
      if (required.includes(field.key)) errors[field.key] = `${field.label} is required for this garment.`;
      continue;
    }
    const number = Number(value);
    const cm = unit === "inches" ? number * 2.54 : number;
    if (!Number.isFinite(number) || cm < field.min || cm > field.max) {
      const min = convertValue(field.min, "cm", unit);
      const max = convertValue(field.max, "cm", unit);
      errors[field.key] = `Enter ${min}–${max} ${unit === "cm" ? "cm" : "in"}.`;
    }
  }
  return errors;
}

export function measurementPayload(values, unit) {
  return { ...Object.fromEntries(MEASUREMENT_FIELDS.filter(({ key }) => values[key] !== "" && values[key] !== undefined && values[key] !== null)
    .map(({ key }) => [key, Number(values[key])])), unit };
}

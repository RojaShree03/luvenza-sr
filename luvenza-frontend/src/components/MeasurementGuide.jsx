import { MEASUREMENT_FIELDS } from "../data/measurementCharts.mjs";

const guideLines = {
  bust: { x1: 68, y1: 112, x2: 152, y2: 112 },
  waist: { x1: 79, y1: 149, x2: 141, y2: 149 },
  hip: { x1: 66, y1: 180, x2: 154, y2: 180 },
  shoulder: { x1: 73, y1: 85, x2: 147, y2: 85 },
  armhole: { x1: 72, y1: 105, x2: 148, y2: 105 },
  sleeveLength: { x1: 152, y1: 90, x2: 183, y2: 200 },
  dressLength: { x1: 98, y1: 82, x2: 98, y2: 286 },
  height: { x1: 34, y1: 32, x2: 34, y2: 320 }
};

export default function MeasurementGuide({ field = "bust", compact = false }) {
  const info = MEASUREMENT_FIELDS.find(item => item.key === field) || MEASUREMENT_FIELDS[0];
  const line = guideLines[info.key];
  return <div className={`rounded-2xl bg-[#f5edef] ${compact ? "p-3" : "p-5"}`}>
    <svg viewBox="0 0 220 350" role="img" aria-label={`${info.label} measurement illustration`} className={`mx-auto w-full ${compact ? "max-h-40" : "max-h-72"}`}>
      <ellipse cx="110" cy="329" rx="66" ry="7" fill="#e3d4d9" />
      <circle cx="110" cy="49" r="22" fill="#ecd9d1" stroke="#947280" strokeWidth="1.5" />
      <path d="M97 69v13l-23 8-16 62-14 49 13 5 28-87-8 38-13 30 17 23 9 108h17l3-106 4 106h17l9-108 17-23-13-30-8-38 28 87 13-5-14-49-16-62-23-8V69" fill="#f0e2db" stroke="#947280" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M78 112Q110 124 143 112M80 149q30 11 60 0M67 180q43 15 86 0" fill="none" stroke="#c7a7b2" strokeDasharray="3 4" />
      <line {...line} stroke="#7d314f" strokeWidth="3" strokeLinecap="round" />
      {[{ cx: line.x1, cy: line.y1 }, { cx: line.x2, cy: line.y2 }].map((point, index) => <circle key={index} {...point} r="4" fill="#7d314f" stroke="#fff" strokeWidth="1.5" />)}
      {info.key === "height" && <path d="M27 32h14M27 320h14" stroke="#7d314f" strokeWidth="2" />}
    </svg>
    {!compact && <><p className="text-xs font-semibold uppercase tracking-[.16em] text-plum-600">How to measure</p><h3 className="mt-2 font-display text-2xl text-plum-900">{info.label}</h3><p className="mt-2 text-sm leading-6 text-plum-800">{info.help}</p><p className="mt-4 text-xs leading-5 text-stone-600">Use a flexible measuring tape over light clothing. These illustrations are guides; the studio confirms fit and wearing ease before tailoring.</p></>}
  </div>;
}

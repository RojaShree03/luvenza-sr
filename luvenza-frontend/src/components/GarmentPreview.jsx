import { useId } from 'react';
import { colourFor, optionVisual, normalizeDesignChoices } from '../data/designOptions.mjs';

const clamp = (number, low, high) => Math.min(high, Math.max(low, number));
const selected = (choices, key, fallback) => choices[key]?.visual || optionVisual(key, choices[key]?.name) || fallback;
const point = number => Math.round(number * 10) / 10;

function neckOpening(style) {
  const shapes = {
    round: 'M151 105 Q180 143 209 105 Q180 116 151 105Z',
    v: 'M151 105 L180 153 L209 105 Q180 116 151 105Z',
    u: 'M150 105 Q150 157 180 158 Q210 157 210 105 Q180 116 150 105Z',
    square: 'M151 105 L151 138 Q180 140 209 138 L209 105 Q180 116 151 105Z',
    sweetheart: 'M148 105 Q154 143 178 134 Q180 145 182 134 Q206 143 212 105 Q180 116 148 105Z',
    boat: 'M135 107 Q180 129 225 107 Q180 116 135 107Z',
    halter: 'M153 105 L166 143 Q180 151 194 143 L207 105 Q180 116 153 105Z',
    scoop: 'M145 105 Q153 164 180 161 Q207 164 215 105 Q180 116 145 105Z',
    keyhole: 'M153 105 Q180 132 207 105 Q180 116 153 105Z M180 131 Q168 140 180 157 Q192 140 180 131Z',
    offshoulder: 'M126 111 Q180 150 234 111 Q180 118 126 111Z',
    high: 'M165 105 Q180 119 195 105 Q180 110 165 105Z',
    mandarin: 'M160 103 Q180 121 200 103 Q180 110 160 103Z',
    peterpan: 'M153 105 Q180 139 207 105 Q180 116 153 105Z',
    asymmetric: 'M145 105 L207 142 L215 105 Q180 116 145 105Z',
    deepv: 'M150 105 L180 177 L210 105 Q180 116 150 105Z'
  };
  return shapes[style] || shapes.round;
}

function sleeveShape(style, end) {
  switch (style) {
    case 'cap': return 'M141 111 Q113 105 106 125 Q108 142 123 145 L137 151Z';
    case 'short': return 'M141 111 Q114 112 107 130 L98 169 Q111 180 128 169 L137 150Z';
    case 'puff': return `M141 111 Q108 94 94 116 Q83 140 103 162 L120 ${end} Q132 ${end + 4} 138 151Z`;
    case 'bell': return `M141 111 Q116 111 106 129 Q103 184 76 ${end} Q100 ${end + 17} 123 ${end + 3} L138 151Z`;
    case 'butterfly': return `M141 111 Q112 105 98 127 Q83 150 74 ${end - 24} Q92 ${end + 4} 118 ${end - 14} L137 151Z`;
    case 'flutter': return `M141 111 Q108 106 99 131 Q91 145 82 ${end - 28} Q94 ${end - 31} 101 ${end - 17} Q110 ${end - 30} 119 ${end - 12} L137 151Z`;
    case 'balloon': return `M141 111 Q107 106 94 133 Q82 191 91 ${end - 20} Q99 ${end + 4} 118 ${end} L138 151Z`;
    case 'bishop': return `M141 111 Q116 108 103 128 Q84 188 79 ${end - 24} Q78 ${end + 4} 115 ${end} L138 151Z`;
    case 'coldshoulder': return `M129 136 Q111 128 103 148 L88 ${end} Q103 ${end + 11} 120 ${end} L138 152Z`;
    case 'ruffle': return `M141 111 Q112 102 101 126 Q88 141 83 ${end - 24} Q96 ${end - 27} 105 ${end - 16} Q115 ${end - 20} 124 ${end - 9} L137 151Z`;
    case 'threequarter': return `M141 111 Q112 112 103 129 L87 ${end} Q103 ${end + 9} 117 ${end} L138 151Z`;
    case 'full': return `M141 111 Q113 112 103 128 L87 ${end} Q101 ${end + 9} 116 ${end} L138 151Z`;
    case 'fitted': return `M141 111 Q116 114 105 131 L97 ${end} Q107 ${end + 6} 117 ${end} L138 151Z`;
    default: return '';
  }
}

function hemEdge(kind, rightX, leftX, rightY, leftY) {
  if (kind === 'ruffled' || kind === 'scalloped') {
    const step = (rightX - leftX) / 6;
    return Array.from({ length: 6 }, (_, index) => {
      const x = rightX - step * (index + 1);
      return `Q${point(x + step / 2)} ${point(rightY + (kind === 'ruffled' ? 17 : 10))} ${point(x)} ${point(leftY)}`;
    }).join(' ');
  }
  return `Q180 ${point((rightY + leftY) / 2 + (kind === 'curved' ? 16 : 7))} ${point(leftX)} ${point(leftY)}`;
}

function bodicePath({ top, silhouette, shoulder, bust, waist, hip, hem, hemY, waistY, hemline }) {
  const shoulderL = 180 - shoulder, shoulderR = 180 + shoulder;
  const chestL = 180 - bust, chestR = 180 + bust;
  const waistL = 180 - waist, waistR = 180 + waist;
  const hipL = 180 - hip, hipR = 180 + hip;
  const hemL = 180 - hem, hemR = 180 + hem;
  const rightY = hemY + (hemline === 'asymmetric' ? 15 : 0);
  const leftY = hemY - (hemline === 'asymmetric' ? 13 : 0);
  const lower = top ? `L${hemR} ${rightY} ${hemEdge(hemline, hemR, hemL, rightY, leftY)} L${waistL} ${waistY}`
    : silhouette === 'mermaid'
      ? `C${hipR + 5} 279 ${180 + hip * .78} 315 ${180 + hip * .79} 327 Q${hemR - 7} 349 ${hemR} ${rightY} ${hemEdge(hemline, hemR, hemL, rightY, leftY)} Q${hemL + 7} 349 ${180 - hip * .79} 327 C${180 - hip * .78} 315 ${hipL - 5} 279 ${hipL} 270 L${waistL} ${waistY}`
      : `C${hipR + 8} 280 ${hemR - 7} ${point((hemY + 280) / 2)} ${hemR} ${rightY} ${hemEdge(hemline, hemR, hemL, rightY, leftY)} C${hemL + 7} ${point((hemY + 280) / 2)} ${hipL - 8} 280 ${hipL} 270 L${waistL} ${waistY}`;
  return `M${point(shoulderL)} 107 Q180 118 ${point(shoulderR)} 107 L${point(chestR)} 118 Q${point(chestR + 8)} 141 ${point(chestR - 5)} 165 L${point(waistR)} ${waistY} ${top ? '' : `L${point(hipR)} 270 `}${lower} L${point(chestL + 5)} 165 Q${point(chestL - 8)} 141 ${point(chestL)} 118Z`;
}

function trouserPath(width, hemY, silhouette, hemline, { topY = 116, curveY = 107, thighY = 191, forkY = 229 } = {}) {
  const outer = 180 + width;
  const leg = silhouette === 'flared' ? 48 : silhouette === 'fitted' ? 28 : silhouette === 'relaxed' ? 43 : 36;
  const leftY = hemY - (hemline === 'asymmetric' ? 10 : 0), rightY = hemY + (hemline === 'asymmetric' ? 10 : 0);
  return `M${180 - width} ${topY} Q180 ${curveY} ${outer} ${topY} L${outer + 6} ${thighY} L${180 + leg} ${rightY} L190 ${rightY} L180 ${forkY} L170 ${leftY} L${180 - leg} ${leftY} L${180 - width - 6} ${thighY}Z`;
}

export default function GarmentPreview({ category = 'dress', productName = '', choices: rawChoices = {}, miniature = false, focus, measurements = {}, size = '', view = 'front' }) {
  const choices = normalizeDesignChoices(rawChoices);
  const id = useId().replaceAll(':', '');
  const back = view === 'back';
  const name = String(productName || '').toLowerCase();
  const kind = /kurti|kurta/.test(name) ? 'kurti' : /gown/.test(name) ? 'gown' : /shirt/.test(name) ? 'shirt' : /blouse/.test(name) ? 'blouse' : /frock/.test(name) ? 'frock' : category;
  const trousers = category === 'trousers', coord = category === 'co-ord', top = ['top','shirt','blouse','kurti'].includes(kind) || category === 'top' || coord;
  const color = /^#[0-9a-f]{6}$/i.test(choices.color?.hex || '') ? choices.color.hex : colourFor(choices.color?.name || 'Burgundy');
  const get = (key, fallback) => selected(choices, key, fallback);
  const sleeve = get('sleeve', 'short'), sleeveLength = sleeve === 'threequarter' ? 'threequarter' : get('sleeveLength', sleeve === 'sleeveless' ? 'none' : ['full','bishop','bell','balloon'].includes(sleeve) ? 'full' : 'short');
  const neck = back ? get('backNeck', 'high') : get('neck', 'round');
  const silhouette = get('silhouette', trousers ? 'straight' : kind === 'kurti' || kind === 'shirt' ? 'straight' : kind === 'frock' ? 'aline' : kind === 'gown' ? 'flared' : top ? 'relaxed' : 'aline');
  const length = get('length', kind === 'kurti' || kind === 'gown' ? 'long' : 'midi'), hemline = get('hemline', 'straight');
  const waistline = get('waistline', 'natural'), pattern = get('pattern', 'solid');
  const texture = get('texture', 'smooth'), fabric = get('fabric', 'linen');
  const embellishment = get('embellishment', 'minimal'), buttons = get('buttons', 'none');
  const closure = get('closure', 'none'), pockets = get('pockets', 'none');
  const values = { ...measurements?.measurements, ...measurements };
  const unit = values.unit === 'inches' ? 2.54 : 1;
  const standard = { XS: .91, S: .96, M: 1, L: 1.05, XL: 1.1, XXL: 1.14 }[size] || 1;
  const scale = (key, base) => clamp(Number(values[key]) > 0 ? Number(values[key]) * unit / base : standard, .88, 1.14);
  const shoulder = point(37 * scale('shoulder', 39)), bust = point(58 * scale('bust', 90));
  const waistScale = scale('waist', 72), hipScale = scale('hip', 96);
  const waistBase = ['kurti','shirt','blouse'].includes(kind) ? 52 : silhouette === 'relaxed' || silhouette === 'shift' ? 52 : silhouette === 'straight' ? 49 : silhouette === 'fitted' || silhouette === 'mermaid' ? 39 : 44;
  const waist = point(waistBase * waistScale), hip = point((silhouette === 'fitted' ? 55 : 62) * hipScale);
  const hemWidths = { aline: 119, fitandflare: 135, empire: 128, wrap: 111, tiered: 132, princess: 112, shift: 94, peplum: 116, mermaid: 130, straight: 89, relaxed: 106, fitted: 81, flared: 140 };
  const hem = point((top ? (kind === 'kurti' ? 72 : Math.min(70, (hemWidths[silhouette] || 105) * .58)) : hemWidths[silhouette] || 110) * hipScale);
  const waistY = waistline === 'empire' || silhouette === 'empire' ? 176 : waistline === 'dropped' ? 249 : 218;
  const lengthBase = top ? { short: 247, midi: 276, long: 307 } : { short: 307, midi: 359, long: 405 };
  const lengthScale = clamp(Number(values.dressLength) > 0 ? Number(values.dressLength) * unit / 105 : 1, .9, 1.1);
  const hemY = point((lengthBase[length] || lengthBase.midi) + (lengthScale - 1) * 52);
  const pantsY = length === 'short' ? 294 : length === 'midi' ? 355 : 409;
  const sleeveEnd = sleeveLength === 'full' ? 289 : sleeveLength === 'threequarter' ? 242 : 182;
  const leftSleeve = sleeve === 'sleeveless' ? '' : sleeveShape(sleeve, sleeveEnd);
  const body = trousers ? trouserPath(60 * hipScale, pantsY, silhouette, hemline)
    : bodicePath({ top, silhouette, shoulder, bust, waist, hip, hem, hemY, waistY, hemline });
  const coordPants = coord ? trouserPath(56 * hipScale, 406, silhouette, hemline, { topY: 253, curveY: 246, thighY: 307, forkY: 329 }) : '';
  const fabricOverlay = fabric;
  const viewBox = miniature && ['neck', 'backNeck'].includes(focus) ? '112 88 136 105'
    : miniature && ['sleeve', 'sleeveLength'].includes(focus) ? '62 92 236 215' : '0 0 360 460';
  const bodyPaths = [body, coordPants].filter(Boolean);
  const hemForDetails = trousers ? pantsY : hemY;

  return <svg xmlns="http://www.w3.org/2000/svg" viewBox={viewBox} role="img"
    aria-label={`${back ? 'Back' : 'Front'} illustrative ${category} preview, ${choices.color?.name || 'Burgundy'}, ${silhouette} silhouette`}
    className={`garment-preview ${miniature ? 'miniature' : ''}`}
    data-preview-view={back ? 'back' : 'front'} data-preview-color={color} data-preview-neck={neck}
    data-preview-sleeve={sleeve} data-preview-sleeve-length={sleeveLength} data-preview-length={length}
    data-preview-pattern={pattern} data-preview-fabric={fabric} data-preview-texture={texture}
    data-preview-silhouette={silhouette} data-preview-waistline={waistline} data-preview-hemline={hemline}
    data-preview-embellishment={embellishment} data-preview-buttons={buttons} data-preview-closure={closure}
    data-preview-pockets={pockets} data-preview-size={size || ''}>
    <defs>
      <pattern id={`${id}linen`} width="7" height="7" patternUnits="userSpaceOnUse"><path d="M1 0V7M5 0V7M0 3H7" stroke="#fff" strokeOpacity=".19" strokeWidth=".6"/></pattern>
      <pattern id={`${id}cotton`} width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".7" fill="#fff" fillOpacity=".19"/><circle cx="6" cy="5" r=".7" fill="#241820" fillOpacity=".08"/></pattern>
      <pattern id={`${id}velvet`} width="8" height="8" patternUnits="userSpaceOnUse"><path d="M1 0V8M5 0V8" stroke="#221820" strokeOpacity=".16"/></pattern>
      <pattern id={`${id}crepe`} width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".7" fill="#fff" fillOpacity=".18"/><circle cx="5" cy="5" r=".6" fill="#241820" fillOpacity=".11"/></pattern>
      <pattern id={`${id}chiffon`} width="12" height="12" patternUnits="userSpaceOnUse"><path d="M-3 12L12 -3M3 15L15 3" stroke="#fff" strokeOpacity=".16"/></pattern>
      <pattern id={`${id}brocade`} width="30" height="30" patternUnits="userSpaceOnUse"><path d="M15 3Q27 15 15 27Q3 15 15 3ZM15 8Q22 15 15 22Q8 15 15 8Z" fill="none" stroke="#e6c996" strokeOpacity=".37"/></pattern>
      <pattern id={`${id}stripes`} width="17" height="17" patternUnits="userSpaceOnUse"><path d="M4 0V17M9 0V17" stroke="#fff5ea" strokeOpacity=".6" strokeWidth="1.6"/></pattern>
      <pattern id={`${id}botanical`} width="42" height="42" patternUnits="userSpaceOnUse"><path d="M21 37Q12 25 22 8M22 22Q6 22 12 13Q22 13 22 22M20 28Q36 26 31 18Q21 19 20 28" fill="none" stroke="#f3e7d2" strokeWidth="1.3" strokeOpacity=".65"/></pattern>
      <pattern id={`${id}dots`} width="19" height="19" patternUnits="userSpaceOnUse"><circle cx="6" cy="5" r="2" fill="#fff5ee" fillOpacity=".65"/><circle cx="15" cy="15" r="1.1" fill="#241820" fillOpacity=".15"/></pattern>
      <pattern id={`${id}paisley`} width="35" height="35" patternUnits="userSpaceOnUse"><path d="M17 5Q32 18 18 28Q6 30 9 19Q12 13 17 5ZM17 13Q23 20 17 23" fill="none" stroke="#f4e4d0" strokeOpacity=".7" strokeWidth="1.5"/></pattern>
      <pattern id={`${id}checks`} width="24" height="24" patternUnits="userSpaceOnUse"><path d="M0 0H24M0 12H24M0 0V24M12 0V24" stroke="#f5ece5" strokeOpacity=".44" strokeWidth="2"/></pattern>
      <pattern id={`${id}jacquard`} width="31" height="31" patternUnits="userSpaceOnUse"><path d="M15 2L29 15L15 29L2 15Z M15 9L22 15L15 22L9 15Z" fill="none" stroke="#f5e5ce" strokeOpacity=".54"/></pattern>
      <pattern id={`${id}woven`} width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 0V8M4 0V8M0 4H8" stroke="#fff" strokeOpacity=".16"/></pattern>
      <pattern id={`${id}ribbed`} width="10" height="10" patternUnits="userSpaceOnUse"><path d="M2 0V10M7 0V10" stroke="#241820" strokeOpacity=".13"/></pattern>
      <pattern id={`${id}pleated`} width="21" height="21" patternUnits="userSpaceOnUse"><path d="M2 0V21M10 0V21M17 0V21" stroke="#fff" strokeOpacity=".2"/></pattern>
      <linearGradient id={`${id}shade`} x1="0" x2="1"><stop stopColor="#241820" stopOpacity=".16"/><stop offset=".24" stopColor="#fff" stopOpacity=".1"/><stop offset=".53" stopColor="#fff" stopOpacity=".23"/><stop offset=".82" stopColor="#fff" stopOpacity=".02"/><stop offset="1" stopColor="#241820" stopOpacity=".16"/></linearGradient>
      <linearGradient id={`${id}satin`} x1="0" x2="1"><stop stopColor="#fff" stopOpacity=".02"/><stop offset=".27" stopColor="#fff" stopOpacity=".36"/><stop offset=".46" stopColor="#fff" stopOpacity="0"/><stop offset=".72" stopColor="#fff" stopOpacity=".2"/><stop offset="1" stopColor="#000" stopOpacity=".1"/></linearGradient>
      <linearGradient id={`${id}silk`} x1="0" x2="1"><stop stopColor="#fff" stopOpacity=".06"/><stop offset=".37" stopColor="#fff" stopOpacity=".19"/><stop offset=".67" stopColor="#fff" stopOpacity=".05"/><stop offset="1" stopColor="#241820" stopOpacity=".11"/></linearGradient>
      <clipPath id={`${id}garment`}>{bodyPaths.map((path, index) => <path key={index} d={path}/>)}</clipPath>
      <filter id={`${id}shadow`}><feDropShadow dx="1" dy="7" stdDeviation="7" floodColor="#432033" floodOpacity=".13"/></filter>
    </defs>
    {!miniature && <><rect x="36" y="30" width="288" height="400" fill="#f8f5f2" stroke="#e5dbd2"/><path d="M180 30V430M36 230H324" stroke="#e7ded7" strokeDasharray="2 8"/><text x="50" y="52" fill="#947d80" fontFamily="Georgia,serif" fontSize="10" letterSpacing="3">LUVENZA ATELIER</text></>}
    <g filter={`url(#${id}shadow)`}>
      {!trousers ? <path d="M178 69Q180 51 190 62Q195 73 182 79L181 88M180 88L119 112M180 88L241 112" fill="none" stroke="#b59c78" strokeWidth="3" strokeLinecap="round"/> : <path d="M142 98V112M218 98V112M142 98H218" fill="none" stroke="#b59c78" strokeWidth="3"/>}
      {!trousers && leftSleeve && <><path d={leftSleeve} fill={color} stroke="#39202d" strokeOpacity=".3"/><path d={leftSleeve} fill={`url(#${id}${fabricOverlay})`} opacity=".45"/>{pattern !== 'solid' && <path d={leftSleeve} fill={`url(#${id}${pattern})`}/>}<g transform="translate(360 0) scale(-1 1)"><path d={leftSleeve} fill={color} stroke="#39202d" strokeOpacity=".3"/><path d={leftSleeve} fill={`url(#${id}${fabricOverlay})`} opacity=".45"/>{pattern !== 'solid' && <path d={leftSleeve} fill={`url(#${id}${pattern})`}/>}</g></>}
      {bodyPaths.map((path, index) => <path key={index} d={path} fill={color} stroke="#39202d" strokeOpacity=".35" strokeWidth="1.5"/>)}
      <g clipPath={`url(#${id}garment)`}>
        <rect x="45" y="96" width="270" height="340" fill={`url(#${id}${fabricOverlay})`} opacity={fabric === 'satin' || fabric === 'silk' ? '.9' : '.55'}/>
        {pattern !== 'solid' && <rect x="45" y="96" width="270" height="340" fill={`url(#${id}${pattern})`}/>}
        {texture !== 'smooth' && <rect x="45" y="96" width="270" height="340" fill={`url(#${id}${texture})`}/>}
        <rect x="45" y="96" width="270" height="340" fill={`url(#${id}shade)`} opacity={fabric === 'velvet' ? '.35' : '.7'}/>
        {!trousers && <><path d={`M151 165 Q139 230 149 ${hemForDetails - 7}M209 165 Q221 230 211 ${hemForDetails - 7}`} stroke="#241820" strokeOpacity=".12" fill="none"/><path d={`M162 226 Q155 302 160 ${hemForDetails - 6}M198 226 Q205 302 200 ${hemForDetails - 6}`} stroke="#fff" strokeOpacity=".17" fill="none"/></>}
        {silhouette === 'tiered' && !trousers && [250, 315].filter(y => y < hemForDetails - 12).map(y => <path key={y} d={`M76 ${y}Q180 ${y + 13} 284 ${y}`} stroke="#fff" strokeOpacity=".48" fill="none" strokeWidth="2"/>)}
        {silhouette === 'princess' && !trousers && <><path d={`M160 134Q150 205 145 ${hemForDetails}`} stroke="#fff" strokeOpacity=".35" fill="none"/><path d={`M200 134Q210 205 215 ${hemForDetails}`} stroke="#fff" strokeOpacity=".35" fill="none"/></>}
        {silhouette === 'wrap' && !trousers && <path d={`M214 144Q180 216 139 ${hemForDetails - 12}`} stroke="#f4e8d5" strokeOpacity=".65" strokeWidth="2" fill="none"/>}
        {hemline === 'cuffed' && !trousers && <path d={`M${180 - hem} ${hemForDetails - 17}Q180 ${hemForDetails - 7} ${180 + hem} ${hemForDetails - 17}`} stroke="#fff5e9" strokeOpacity=".6" strokeWidth="7" fill="none"/>}
        {silhouette === 'peplum' && !trousers && <path d={`M122 ${waistY}Q180 ${waistY + 22} 238 ${waistY}L247 ${waistY + 32}Q180 ${waistY + 50} 113 ${waistY + 32}Z`} fill={color} stroke="#f5e9d6" strokeOpacity=".45"/>}
        {trousers && <><path d={`M113 ${waistline === 'empire' ? 125 : waistline === 'dropped' ? 146 : 135}Q180 ${waistline === 'empire' ? 133 : waistline === 'dropped' ? 154 : 143} 247 ${waistline === 'empire' ? 125 : waistline === 'dropped' ? 146 : 135}M180 135V229M142 161L136 ${pantsY - 10}M218 161L224 ${pantsY - 10}`} stroke="#fff" strokeOpacity=".5" fill="none" strokeWidth="2"/><path d={`M178 230L166 ${pantsY - 9}M182 230L194 ${pantsY - 9}`} stroke="#241820" strokeOpacity=".13" fill="none"/>{waistline === 'belted' && <><rect x="114" y="129" width="132" height="11" fill="#241820" fillOpacity=".18"/><rect x="175" y="128" width="10" height="13" rx="2" fill="none" stroke="#e3c792" strokeWidth="2"/></>}{hemline === 'cuffed' && <><path d={`M${180 - (silhouette === 'flared' ? 48 : 36)} ${pantsY - 19}H169M191 ${pantsY - 19}H${180 + (silhouette === 'flared' ? 48 : 36)}`} stroke="#fff5e9" strokeWidth="5" strokeOpacity=".56"/></>}</>}
        {waistline === 'belted' && !trousers && <><rect x="113" y={waistY - 3} width="134" height="9" fill="#251a20" fillOpacity=".13"/><rect x="175" y={waistY - 5} width="10" height="13" rx="2" fill="none" stroke="#d8c093" strokeWidth="2"/></>}
        {waistline !== 'belted' && !trousers && <path d={`M109 ${waistY}Q180 ${waistY + 8} 251 ${waistY}`} stroke="#fff" strokeOpacity=".45" fill="none"/>}
        {embellishment === 'embroidery' && <path d="M147 180Q145 153 172 143M151 167Q132 160 145 151Q158 150 151 167M156 155Q179 155 169 145" fill="none" stroke="#d8c093" strokeWidth="2"/>}
        {embellishment === 'lace' && <path d={`M87 ${hemForDetails - 26}Q110 ${hemForDetails - 39} 133 ${hemForDetails - 26}Q156 ${hemForDetails - 39} 180 ${hemForDetails - 26}Q204 ${hemForDetails - 39} 227 ${hemForDetails - 26}Q250 ${hemForDetails - 39} 273 ${hemForDetails - 26}`} fill="none" stroke="#f7e8dc" strokeWidth="3" strokeDasharray="3 2"/>}
        {embellishment === 'ruffles' && [hemForDetails - 34, hemForDetails - 20].map(y => <path key={y} d={`M78 ${y}Q95 ${y - 11} 112 ${y}Q129 ${y - 11} 146 ${y}Q163 ${y - 11} 180 ${y}Q197 ${y - 11} 214 ${y}Q231 ${y - 11} 248 ${y}Q265 ${y - 11} 282 ${y}`} fill="none" stroke="#fff5e9" strokeOpacity=".64" strokeWidth="2"/>)}
        {['beads', 'sequins', 'pearls'].includes(embellishment) && Array.from({ length: embellishment === 'sequins' ? 15 : 7 }, (_, index) => <circle key={index} cx={145 + (index % 5) * 17} cy={157 + Math.floor(index / 5) * 13} r={embellishment === 'sequins' ? 2.4 : 3.4} fill={embellishment === 'sequins' ? '#f3d997' : '#f8f0df'} stroke="#bda57e" strokeWidth=".6"/>)}
        {pockets === 'patch' && <path d={trousers ? 'M121 163V194Q137 201 153 194V163Z M207 163V194Q223 201 239 194V163Z' : 'M121 245V279Q137 288 153 279V245Z M207 245V279Q223 288 239 279V245Z'} fill={color} stroke="#f5e9d6" strokeOpacity=".65" strokeWidth="1.5"/>}
        {pockets === 'side' && <path d={trousers ? 'M113 157Q130 168 138 179M247 157Q230 168 222 179' : 'M112 245Q128 257 134 266M248 245Q232 257 226 266'} fill="none" stroke="#f5e9d6" strokeOpacity=".72" strokeWidth="2"/>}
        {closure === 'zipper' && <path d={trousers ? 'M180 138V183M176 147H184' : `M180 151V${Math.min(hemForDetails - 18, 258)}M176 165H184`} stroke="#e9d5b5" strokeWidth="1.8" fill="none"/>}
        {closure === 'buttons' && <path d={trousers ? 'M180 139V178' : `M180 150V${Math.min(hemForDetails - 18, 272)}`} stroke="#fff" strokeOpacity=".42" strokeWidth="1.6"/>}
        {closure === 'tieup' && <path d={trousers ? 'M180 144Q164 135 151 144Q162 157 180 147Q198 157 209 144Q196 135 180 144ZM180 148L168 169M180 148L192 169' : 'M180 187Q157 167 154 187Q163 201 180 189Q197 201 206 187Q203 167 180 187ZM180 190L169 216M180 190L193 217'} fill="none" stroke="#f6e8d4" strokeWidth="2.4"/>}
      </g>
      {!trousers && <><path d={neckOpening(neck)} fill="#f8f5f2" stroke="#39202d" strokeOpacity=".24" strokeWidth="1.1"/>{neck === 'mandarin' && <path d="M160 106V91Q180 100 200 91V106" fill={color} stroke="#39202d" strokeOpacity=".5" strokeWidth="1.4"/>}{neck === 'peterpan' && <path d="M151 107Q156 126 180 124Q204 126 209 107M180 124V134" fill="none" stroke="#f4e9db" strokeWidth="6" strokeLinecap="round"/>}{neck === 'keyhole' && <circle cx="180" cy="155" r="2" fill="#d7bb8a"/>}</>}
      {sleeve === 'coldshoulder' && !trousers && <><path d="M116 119Q123 108 140 112L132 137Q123 133 116 119Z" fill="#f8f5f2"/><g transform="translate(360 0) scale(-1 1)"><path d="M116 119Q123 108 140 112L132 137Q123 133 116 119Z" fill="#f8f5f2"/></g></>}
      {['puff', 'balloon', 'bishop', 'ruffle'].includes(sleeve) && !trousers && <><path d="M100 125Q112 136 126 125M100 162Q112 170 124 160" stroke="#f6eee4" strokeOpacity=".48" fill="none"/><g transform="translate(360 0) scale(-1 1)"><path d="M100 125Q112 136 126 125M100 162Q112 170 124 160" stroke="#f6eee4" strokeOpacity=".48" fill="none"/></g></>}
      {!trousers && <><path d="M143 110Q133 124 126 145M217 110Q227 124 234 145" stroke="#fff" strokeOpacity=".46" fill="none"/><path d={`M${180 - hem} ${hemY - 4}Q180 ${hemY + 7} ${180 + hem} ${hemY - 4}`} stroke="#fff" strokeOpacity=".43" fill="none" strokeWidth="2"/></>}
      {!back && buttons !== 'none' && Array.from({ length: trousers ? 1 : top ? 3 : 5 }, (_, index) => <circle key={index} cx="180" cy={trousers ? 137 : 158 + index * 29} r="3.1" fill={buttons === 'gold' ? '#c09a59' : buttons === 'fabric' ? color : '#f5ead9'} stroke="#725c52" strokeWidth=".8"/>)}
      {back && <path d={`M180 ${neck === 'deepv' ? 177 : 151}V${Math.min(hemForDetails - 15, 285)}`} stroke="#f2e8da" strokeOpacity=".56" strokeWidth="1.5" fill="none"/>}
    </g>
    {!miniature && <text x="180" y="451" textAnchor="middle" fill="#897478" fontFamily="Georgia,serif" fontSize="11" letterSpacing="1.5">DESIGNED BY YOU</text>}
  </svg>;
}

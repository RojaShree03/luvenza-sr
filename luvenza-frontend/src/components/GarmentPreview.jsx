import { useId } from 'react';
import { colourFor, optionVisual } from '../data/designOptions.mjs';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export default function GarmentPreview({ category = 'dress', choices = {}, miniature = false, focus, measurements = {}, size = '' }) {
  const id = useId().replaceAll(':', '');
  const allowed = { sleeve: ['short', 'long', 'sleeveless', 'cap', 'fitted', 'puff', 'bell'], neck: ['round', 'v', 'square'], length: ['short', 'midi', 'long'], pattern: ['solid', 'stripes', 'botanical', 'dots'], fabric: ['linen', 'cotton', 'satin', 'silk', 'velvet', 'crepe'], embellishment: ['minimal', 'pearls', 'embroidery'] };
  const get = (key, fallback) => allowed[key].includes(choices[key]?.visual) ? choices[key].visual : optionVisual(key, choices[key]?.name) || fallback;
  const colour = /^#[0-9a-fA-F]{6}$/.test(choices.color?.hex || '') ? choices.color.hex : colourFor(choices.color?.name || 'Burgundy');
  const sleeve = get('sleeve', 'short'), neck = get('neck', 'round'), length = get('length', 'midi');
  const pattern = get('pattern', 'solid'), fabric = get('fabric', 'linen'), embellishment = get('embellishment', 'minimal');
  const productCategory = String(category).toLowerCase();
  const trousers = /trouser|bottom|pant/.test(productCategory), top = /top|shirt|blouse/.test(productCategory);
  const silhouette = String(choices.silhouette?.visual || choices.silhouette?.name || (trousers ? 'straight' : top ? 'relaxed' : 'aline')).toLowerCase().replace(/[^a-z]/g, '');
  const measures = { ...measurements?.measurements, ...measurements };
  const unitFactor = measures.unit === 'inches' ? 2.54 : 1;
  const measureScale = (key, base, min, max) => clamp(Number(measures[key]) > 0 ? Number(measures[key]) * unitFactor / base : 1, min, max);
  const bustScale = measureScale('bust', 90, .88, 1.14), waistScale = measureScale('waist', 72, .88, 1.14), hipScale = measureScale('hip', 96, .88, 1.14);
  const shoulderScale = measureScale('shoulder', 39, .9, 1.1), lengthScale = measureScale('dressLength', 105, .82, 1.18), sleeveScale = measureScale('sleeveLength', 58, .6, 1.4);
  const baseHem = length === 'short' ? 292 : length === 'long' ? 408 : 360;
  const hem = top ? (length === 'short' ? 248 : length === 'long' ? 295 : 270) : Math.round(baseHem + (lengthScale - 1) * 70);
  const trouserHem = length === 'short' ? 270 : length === 'midi' ? 355 : 412;
  const shoulderHalf = 38 * shoulderScale, chestHalf = 60 * bustScale;
  let waistHalf = 37 * waistScale;
  if (silhouette === 'relaxed') waistHalf = Math.max(waistHalf, chestHalf * .86);
  if (silhouette === 'straight') waistHalf = Math.max(waistHalf, chestHalf * .96);
  const baseHemHalf = silhouette === 'fitted' ? 80 : silhouette === 'straight' ? 88 : silhouette === 'relaxed' ? 104 : silhouette === 'flared' ? 136 : 120;
  const hemHalf = top ? (silhouette === 'fitted' ? 52 : silhouette === 'straight' ? 61 : 66) : baseHemHalf * hipScale;
  const hipHalf = Math.max(57 * hipScale, Math.min(hemHalf, 68 * hipScale));
  const torsoBody = `M${180 - shoulderHalf} 103 Q180 123 ${180 + shoulderHalf} 103 L${180 + chestHalf} 111 L${180 + chestHalf + 17} 156 L${180 + chestHalf - 3} 171 L${180 + chestHalf - 15} 151 L${180 + chestHalf - 19} 219 Q180 225 ${180 + waistHalf} 219 L${180 + hipHalf} 278 L${180 + hemHalf} ${hem} Q180 ${hem + 15} ${180 - hemHalf} ${hem} L${180 - hipHalf} 278 L${180 - waistHalf} 219 Q180 225 ${180 - chestHalf + 19} 219 L${180 - chestHalf + 15} 151 L${180 - chestHalf + 3} 171 L${180 - chestHalf - 17} 156 L${180 - chestHalf} 111 Z`;
  const body = trousers ? `M${180 - 56 * hipScale} 110 Q180 100 ${180 + 56 * hipScale} 110 L249 193 L243 ${trouserHem} L191 ${trouserHem} L181 221 L170 ${trouserHem} L118 ${trouserHem} L111 193 Z` : torsoBody;
  const neckline = neck === 'v' ? 'M151 104 L180 151 L209 104 Q180 117 151 104' : neck === 'square' ? 'M151 104 L151 137 L209 137 L209 104 Q180 117 151 104' : 'M151 104 Q180 164 209 104 Q180 117 151 104';
  const sleeveLength = Math.round(128 * sleeveScale);
  const sleeveLeft = sleeve === 'sleeveless' ? '' : sleeve === 'cap' ? 'M119 108Q102 108 99 124L111 148L135 138Z' : sleeve === 'puff' ? 'M119 108Q91 98 89 122Q90 145 111 153L137 138Z' : sleeve === 'bell' ? `M119 108L102 120L83 ${sleeveLength + 110}Q98 ${sleeveLength + 126} 119 ${sleeveLength + 116}L139 151Z` : sleeve === 'long' || sleeve === 'fitted' ? `M119 108L101 119L84 ${sleeveLength + 105}L${sleeve === 'fitted' ? 101 : 111} ${sleeveLength + 114}L137 151Z` : 'M119 108L101 119L93 169L118 181L138 151Z';
  const fabricFill = `url(#${id}${fabric === 'silk' ? 'satin' : fabric})`;
  const buttonStyle = String(choices.buttons?.visual || choices.buttons?.name || 'none').toLowerCase();
  const showButtons = !/none/.test(buttonStyle) && !trousers;
  const buttonFill = /gold|brass/.test(buttonStyle) ? '#c09a59' : '#f5ead9';
  const viewBox = miniature && focus === 'neck' ? '126 96 108 78' : miniature && focus === 'sleeve' ? '60 94 240 215' : '0 0 360 460';
  return <svg xmlns="http://www.w3.org/2000/svg" viewBox={viewBox} role="img" aria-label={`Illustrative ${category} preview, ${choices.color?.name || 'Burgundy'}, ${choices.length?.name || 'Midi'} length, ${silhouette} silhouette`} className={`garment-preview ${miniature ? 'miniature' : ''}`} data-preview-color={colour} data-preview-neck={neck} data-preview-sleeve={sleeve} data-preview-length={length} data-preview-pattern={pattern} data-preview-fabric={fabric} data-preview-silhouette={silhouette} data-preview-size={size || ''}>
    <defs>
      <pattern id={`${id}linen`} width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 0V6M3 0V6M0 0H6M0 3H6" stroke="#fff" strokeOpacity=".17" strokeWidth=".5"/></pattern>
      <pattern id={`${id}cotton`} width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".7" fill="#fff" fillOpacity=".19"/><circle cx="6" cy="6" r=".7" fill="#241820" fillOpacity=".08"/></pattern>
      <pattern id={`${id}stripes`} width="16" height="16" patternUnits="userSpaceOnUse"><path d="M4 0V16M8 0V16" stroke="#fff" strokeOpacity=".5" strokeWidth="1.5"/></pattern>
      <pattern id={`${id}botanical`} width="42" height="42" patternUnits="userSpaceOnUse"><path d="M21 36Q12 25 22 9M22 22Q6 22 12 13Q22 13 22 22M20 28Q36 26 31 18Q21 19 20 28" fill="none" stroke="#f3e7d2" strokeWidth="1.2" strokeOpacity=".6"/></pattern>
      <pattern id={`${id}dots`} width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="5" cy="5" r="1.3" fill="#fff5ee" fillOpacity=".72"/><circle cx="14" cy="14" r="1" fill="#241820" fillOpacity=".12"/></pattern>
      <pattern id={`${id}velvet`} width="9" height="9" patternUnits="userSpaceOnUse"><path d="M1 0v9M5 0v9" stroke="#fff" strokeOpacity=".1" strokeWidth="1"/></pattern>
      <pattern id={`${id}crepe`} width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".7" fill="#fff" fillOpacity=".18"/><circle cx="6" cy="5" r=".6" fill="#241820" fillOpacity=".1"/></pattern>
      <linearGradient id={`${id}shade`} x1="0" x2="1"><stop stopColor="#241820" stopOpacity=".16"/><stop offset=".28" stopColor="#fff" stopOpacity=".11"/><stop offset=".54" stopColor="#fff" stopOpacity=".25"/><stop offset=".78" stopColor="#fff" stopOpacity=".02"/><stop offset="1" stopColor="#241820" stopOpacity=".14"/></linearGradient>
      <linearGradient id={`${id}satin`} x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity=".02"/><stop offset=".32" stopColor="#fff" stopOpacity=".3"/><stop offset=".55" stopColor="#fff" stopOpacity="0"/><stop offset="1" stopColor="#000" stopOpacity=".12"/></linearGradient>
      <clipPath id={`${id}body`}><path d={body}/></clipPath>
      <filter id={`${id}shadow`}><feDropShadow dx="1" dy="7" stdDeviation="7" floodColor="#432033" floodOpacity=".12"/></filter>
    </defs>
      {!miniature && <><path d="M36 32H324V430H36Z" fill="#f8f5f2" stroke="#e1d7cf"/><path d="M180 32V430M36 230H324" stroke="#e1d7cf" strokeDasharray="2 7"/><text x="50" y="53" fill="#947d80" fontFamily="Georgia,serif" fontSize="10" letterSpacing="3">LUVENZA ATELIER</text></>}
    <g filter={`url(#${id}shadow)`}>
      {!trousers && <path d="M178 69Q180 51 190 62Q195 73 182 79L181 88M180 88L119 111M180 88L242 111" fill="none" stroke="#b59c78" strokeWidth="3" strokeLinecap="round"/>}
      <path d={body} fill={colour} stroke="#39202d" strokeOpacity=".35" strokeWidth="1.5"/>
      {!trousers && sleeveLeft && <><path d={sleeveLeft} fill={colour} stroke="#39202d" strokeOpacity=".3"/><path d={sleeveLeft} fill={fabricFill} opacity=".5"/>{pattern !== 'solid' && <path d={sleeveLeft} fill={`url(#${id}${pattern})`} opacity=".72"/>}<g transform="translate(360 0) scale(-1 1)"><path d={sleeveLeft} fill={colour} stroke="#39202d" strokeOpacity=".3"/><path d={sleeveLeft} fill={fabricFill} opacity=".5"/>{pattern !== 'solid' && <path d={sleeveLeft} fill={`url(#${id}${pattern})`} opacity=".72"/>}</g>{sleeve === 'puff' && <><path d="M98 115q9 8 17 0m-15 7q8 7 15 0" fill="none" stroke="#6f4655" strokeOpacity=".45"/><g transform="translate(360 0) scale(-1 1)"><path d="M98 115q9 8 17 0m-15 7q8 7 15 0" fill="none" stroke="#6f4655" strokeOpacity=".45"/></g></>}</>}
      {!trousers && sleeve === 'sleeveless' && <><path d="M119 108L103 165L126 178L143 109Z" fill="#f3eee7"/><path d="M241 108L257 165L234 178L217 109Z" fill="#f3eee7"/></>}
      <g clipPath={`url(#${id}body)`}>
        <rect x="60" y="100" width="240" height="330" fill={fabricFill}/>
        {pattern !== 'solid' && <rect x="60" y="100" width="240" height="330" fill={`url(#${id}${pattern})`}/>}
        <rect x="60" y="90" width="240" height="340" fill={`url(#${id}shade)`} opacity={fabric === 'satin' || fabric === 'silk' ? '.85' : '.4'}/>
        {trousers ? <><path d="M119 128Q180 119 239 128M180 123V218M141 130L134 396M218 130L223 396" stroke="#fff" strokeOpacity=".25" fill="none"/><circle cx="181" cy="116" r="3" fill="#d7c3a1"/>{embellishment === 'pearls' && [145, 163, 181].map(y => <circle cx="126" cy={y} r="3.5" fill="#f8f1df" stroke="#c4b18e" key={y}/>)}{embellishment === 'embroidery' && <path d="M211 188Q209 160 230 149M215 174Q197 162 206 155Q221 157 215 174M220 162Q239 163 234 151" fill="none" stroke="#d8c093" strokeWidth="2"/>}</> : <><path d={`M141 220Q180 227 219 220M130 ${hem - 9}Q180 ${hem + 3} 230 ${hem - 9}`} stroke="#fff" strokeOpacity=".35" fill="none"/><path d={`M159 228Q145 290 151 ${hem}M201 228Q215 290 209 ${hem}`} stroke="#241820" strokeOpacity=".16" fill="none"/>
          {embellishment === 'pearls' && [164, 183, 202].map(y => <circle key={y} cx="180" cy={y} r="3.5" fill="#f8f1df" stroke="#c4b18e"/>)}
          {embellishment === 'embroidery' && <path d="M153 172Q150 142 172 139M155 163Q140 151 149 146Q159 148 155 163M158 151Q177 149 170 142" fill="none" stroke="#d8c093" strokeWidth="2"/>}</>}
      </g>
      {!trousers && <path d={neckline} fill="#f3eee7" stroke="#39202d" strokeOpacity=".2" strokeWidth="1"/>}
    </g>
      {!trousers && showButtons && Array.from({ length: Math.max(3, Math.floor((hem - 160) / 35)) }, (_, index) => <circle key={index} cx="180" cy={160 + index * 28} r="3.5" fill={buttonFill} stroke="#765c58" strokeOpacity=".6" strokeWidth=".7"/>)}
    {!miniature && <text x="180" y="451" textAnchor="middle" fill="#897478" fontFamily="Georgia,serif" fontSize="11" letterSpacing="1.5">DESIGNED BY YOU</text>}
  </svg>;
}

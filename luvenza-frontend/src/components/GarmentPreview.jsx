import { useId } from 'react';
import { colourFor, optionVisual } from '../data/designOptions.mjs';

export default function GarmentPreview({ category = 'dress', choices = {}, miniature = false, focus, inference = false }) {
  const id = useId().replaceAll(':', '');
  const allowed = { sleeve: ['short', 'long', 'sleeveless'], neck: ['round', 'v', 'square'], length: ['short', 'midi', 'long'], pattern: ['solid', 'stripes', 'botanical'], fabric: ['linen', 'cotton', 'satin'], embellishment: ['minimal', 'pearls', 'embroidery'] };
  const get = (key, fallback) => allowed[key].includes(choices[key]?.visual) ? choices[key].visual : optionVisual(key, choices[key]?.name) || fallback;
  const colour = /^#[0-9a-fA-F]{6}$/.test(choices.color?.hex || '') ? choices.color.hex : colourFor(choices.color?.name || 'Burgundy');
  const sleeve = get('sleeve', 'short'), neck = get('neck', 'round'), length = get('length', 'midi');
  const pattern = get('pattern', 'solid'), fabric = get('fabric', 'linen'), embellishment = get('embellishment', 'minimal');
  const trousers = /trouser|bottom/.test(category);
  const top = /top|shirt|blouse/.test(category);
  const hem = top ? (length === 'short' ? 248 : length === 'long' ? 295 : 270) : length === 'short' ? 292 : length === 'long' ? 408 : 360;
  const trouserHem = length === 'short' ? 270 : length === 'midi' ? 355 : 412;
  const flatLayLongSleeves = inference && !trousers && sleeve === 'long';
  const body = trousers ? `M124 110 Q180 100 236 110 L249 193 L243 ${trouserHem} L191 ${trouserHem} L181 221 L170 ${trouserHem} L118 ${trouserHem} L111 193 Z` :
    flatLayLongSleeves ? `M142 103 L118 111 L94 153 L66 245 L94 252 L126 172 L140 219 L${top ? 127 : 100} ${hem} Q180 ${hem + 15} ${top ? 233 : 260} ${hem} L220 219 L234 172 L266 252 L294 245 L266 153 L242 111 L218 103 Q180 123 142 103 Z` :
    `M142 103 L118 111 L105 161 L126 173 L136 148 L140 219 L${top ? 127 : 100} ${hem} Q180 ${hem + 15} ${top ? 233 : 260} ${hem} L220 219 L224 148 L234 173 L255 161 L242 111 L218 103 Q180 123 142 103 Z`;
  const neckline = neck === 'v' ? 'M151 104 L180 151 L209 104 Q180 117 151 104' : neck === 'square' ? 'M151 104 L151 137 L209 137 L209 104 Q180 117 151 104' : 'M151 104 Q180 164 209 104 Q180 117 151 104';
  const viewBox = inference ? (top ? '45 35 270 295' : '45 70 270 370') : miniature && focus === 'neck' ? '126 96 108 78' : miniature && focus === 'sleeve' ? '60 94 240 215' : '0 0 360 460';
  return <svg xmlns="http://www.w3.org/2000/svg" viewBox={viewBox} width={inference ? 1024 : undefined} height={inference ? 1280 : undefined} role="img" aria-label={`Illustrative ${category} preview, ${choices.color?.name || 'Burgundy'}, ${optionVisual('neck', choices.neck?.name) ? choices.neck.name : 'basic neckline'}, ${optionVisual('sleeve', choices.sleeve?.name) ? choices.sleeve.name : 'basic sleeve shape'}, ${choices.length?.name || 'Midi'} length`} className={`garment-preview ${miniature ? 'miniature' : ''}`} data-garment-source={inference ? 'saved-design' : undefined} data-preview-color={colour} data-preview-neck={neck} data-preview-length={length}>
    <defs>
      <pattern id={`${id}linen`} width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 0V6M3 0V6M0 0H6M0 3H6" stroke="#fff" strokeOpacity=".17" strokeWidth=".5"/></pattern>
      <pattern id={`${id}cotton`} width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".7" fill="#fff" fillOpacity=".19"/><circle cx="6" cy="6" r=".7" fill="#241820" fillOpacity=".08"/></pattern>
      <pattern id={`${id}stripes`} width="16" height="16" patternUnits="userSpaceOnUse"><path d="M4 0V16M8 0V16" stroke="#fff" strokeOpacity=".5" strokeWidth="1.5"/></pattern>
      <pattern id={`${id}botanical`} width="42" height="42" patternUnits="userSpaceOnUse"><path d="M21 36Q12 25 22 9M22 22Q6 22 12 13Q22 13 22 22M20 28Q36 26 31 18Q21 19 20 28" fill="none" stroke="#f3e7d2" strokeWidth="1.2" strokeOpacity=".6"/></pattern>
      <linearGradient id={`${id}satin`} x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity=".02"/><stop offset=".32" stopColor="#fff" stopOpacity=".3"/><stop offset=".55" stopColor="#fff" stopOpacity="0"/><stop offset="1" stopColor="#000" stopOpacity=".12"/></linearGradient>
      <clipPath id={`${id}body`}><path d={body}/></clipPath>
      <filter id={`${id}shadow`}><feDropShadow dx="1" dy="7" stdDeviation="7" floodColor="#432033" floodOpacity=".12"/></filter>
    </defs>
    {!miniature && !inference && <><path d="M36 32H324V430H36Z" fill="none" stroke="#e1d7cf"/><path d="M180 32V430M36 230H324" stroke="#e1d7cf" strokeDasharray="2 7"/><text x="50" y="53" fill="#947d80" fontFamily="Georgia,serif" fontSize="10" letterSpacing="3">LUVENZA ATELIER</text></>}
    <g filter={`url(#${id}shadow)`}>
      {!trousers && !inference && <path d="M178 69Q180 51 190 62Q195 73 182 79L181 88M180 88L119 111M180 88L242 111" fill="none" stroke="#b59c78" strokeWidth="3" strokeLinecap="round"/>}
      <path d={body} fill={colour} stroke="#39202d" strokeOpacity=".35" strokeWidth="1.5"/>
      {!trousers && sleeve === 'long' && !inference && <><path d="M119 111L101 118L72 247L96 253L130 151" fill={colour} stroke="#39202d" strokeOpacity=".3"/><path d="M241 111L259 118L288 247L264 253L230 151" fill={colour} stroke="#39202d" strokeOpacity=".3"/></>}
      {!trousers && sleeve === 'sleeveless' && <><path d="M119 108L103 165L126 178L143 109Z" fill="#f3eee7"/><path d="M241 108L257 165L234 178L217 109Z" fill="#f3eee7"/></>}
      <g clipPath={`url(#${id}body)`}>
        <rect x={inference ? '60' : '80'} y="100" width={inference ? '240' : '200'} height="330" fill={`url(#${id}${fabric})`}/>
        {pattern !== 'solid' && <rect x={inference ? '60' : '80'} y="100" width={inference ? '240' : '200'} height="330" fill={`url(#${id}${pattern})`}/>}
        {trousers ? <><path d="M119 128Q180 119 239 128M180 123V218M141 130L134 396M218 130L223 396" stroke="#fff" strokeOpacity=".25" fill="none"/><circle cx="181" cy="116" r="3" fill="#d7c3a1"/>{embellishment === 'pearls' && [145, 163, 181].map(y => <circle cx="126" cy={y} r="3.5" fill="#f8f1df" stroke="#c4b18e" key={y}/>)}{embellishment === 'embroidery' && <path d="M211 188Q209 160 230 149M215 174Q197 162 206 155Q221 157 215 174M220 162Q239 163 234 151" fill="none" stroke="#d8c093" strokeWidth="2"/>}</> : <><path d={`M141 220Q180 227 219 220M130 ${hem - 9}Q180 ${hem + 3} 230 ${hem - 9}`} stroke="#fff" strokeOpacity=".35" fill="none"/><path d={`M159 228Q145 290 151 ${hem}M201 228Q215 290 209 ${hem}`} stroke="#241820" strokeOpacity=".16" fill="none"/>
          {embellishment === 'pearls' && [164, 183, 202].map(y => <circle key={y} cx="180" cy={y} r="3.5" fill="#f8f1df" stroke="#c4b18e"/>)}
          {embellishment === 'embroidery' && <path d="M153 172Q150 142 172 139M155 163Q140 151 149 146Q159 148 155 163M158 151Q177 149 170 142" fill="none" stroke="#d8c093" strokeWidth="2"/>}</>}
      </g>
      {!trousers && <path d={neckline} fill="#f3eee7" stroke="#39202d" strokeOpacity=".2" strokeWidth="1"/>}
    </g>
    {!miniature && !inference && <text x="180" y="451" textAnchor="middle" fill="#897478" fontFamily="Georgia,serif" fontSize="11" letterSpacing="1.5">DESIGNED BY YOU</text>}
  </svg>;
}

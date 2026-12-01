import { Check } from 'lucide-react';
import GarmentPreview from './GarmentPreview';

function OptionArt({ type, option, category }) {
  if (['neck', 'backNeck', 'sleeve'].includes(type) && !option.visual) return <span className="px-3 text-center text-[10px] leading-5 text-stone-600">Studio sketch needed</span>;
  if (type === 'color') return <span className="studio-colour-dot" style={{ backgroundColor: option.hex }} />;
  if (type === 'fabric') return <div className={`studio-fabric studio-fabric-${option.visual}`}><span/></div>;
  if (['pattern', 'texture'].includes(type)) return <div className={`studio-pattern studio-pattern-${option.visual}`} />;
  if (type === 'embellishment') return <svg viewBox="0 0 120 70" aria-hidden="true"><path d="M10 48Q60 60 110 48" stroke="#bd9b81" fill="none"/>{option.visual === 'pearls' ? [30, 60, 90].map(x => <circle cx={x} cy="30" r="7" key={x} fill="#f4eddf" stroke="#bfa682"/>) : option.visual === 'embroidery' ? <path d="M43 54Q49 19 77 12M52 38Q23 33 37 22Q56 21 52 38M58 28Q84 31 83 15Q64 12 58 28" fill="none" stroke="#946c5d" strokeWidth="2"/> : <path d="M30 22H90M30 27H90" stroke="#baa8aa" strokeWidth="1"/>}</svg>;
  if (type === 'buttons') return <span className={`studio-button-sample studio-button-${option.visual}`} aria-hidden="true"><i/><i/><i/></span>;
  const choices = { [type]: option, color: { name: 'Ivory', hex: '#d2bba9' } };
  if (type === 'sleeveLength') choices.sleeve = { name: option.visual === 'none' ? 'Sleeveless' : 'Fitted sleeves', visual: option.visual === 'none' ? 'sleeveless' : 'fitted' };
  return <GarmentPreview category={category || 'dress'} choices={choices} miniature focus={type} view={type === 'backNeck' ? 'back' : 'front'} />;
}

export default function VisualDesignOptions({ fields = [], options, choices, onChange, category }) {
  return <div className="space-y-7">{fields.map(({ key, title, subtitle }, index) => <fieldset key={key} className="studio-options">
    <legend className="w-full"><span className="studio-option-heading"><span>{String(index + 1).padStart(2, '0')}</span>{title}</span><span className="mt-1 block text-xs text-stone-500">{subtitle}</span></legend>
    <div className={`studio-options-grid ${key === 'color' ? 'studio-swatches' : ''}`}>{(options[key] || []).map(option => {
      const selected = choices[key]?.name === option.name;
      return <label key={option.componentId || option.name} className={`studio-choice ${selected ? 'is-selected' : ''}`}>
        <input className="sr-only" type="radio" aria-label={option.name} name={`choice-${key}`} value={option.name} checked={selected} onChange={() => onChange(key, option)} />
        <span aria-hidden="true" className={`studio-choice-art studio-art-${key}`}><OptionArt type={key} option={option} category={category}/>{selected && <span className="studio-choice-check"><Check size={11}/></span>}</span>
        <span className="studio-choice-name">{option.name}</span>{option.description && <span className="studio-choice-description">{option.description}</span>}
      </label>;
    })}</div>
  </fieldset>)}</div>;
}

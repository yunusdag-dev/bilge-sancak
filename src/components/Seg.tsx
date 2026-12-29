import { sfx } from '../utils/sound';

/** Yan yana seçenek düğmeleri. */
export function Seg({ label, value, onChange, items }: { label: string; value: string; onChange: (v: string) => void; items: string[][] }) {
  return (
    <div>
      <div className="mb-1 text-xs font-bold opacity-70">{label}</div>
      <div className="flex gap-1.5 rounded-xl bg-[#7a4a1a]/15 p-1">
        {items.map(([v, l]) => (
          <button key={v} onClick={() => { sfx.click(); onChange(v); }} aria-pressed={value === v}
            className={`flex-1 py-2 text-sm font-bold ${value === v ? 'gilt gilt-s' : 'border-[1.5px] border-transparent'}`}>{l}</button>
        ))}
      </div>
    </div>
  );
}

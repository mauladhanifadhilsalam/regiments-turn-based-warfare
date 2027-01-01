/** A row of choices, of which one is made. */
export const Segmented = <T extends string | number>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) => (
  <div className="flex border border-[#141414]" role="radiogroup" aria-label={label}>
    {options.map(([v, text]) => (
      <button
        key={v}
        role="radio"
        aria-checked={value === v}
        onClick={() => onChange(v)}
        className={'px-2.5 py-1.5 text-[10px] uppercase font-bold whitespace-nowrap ' + (value === v ? 'bg-[#141414] text-[#E4E3E0]' : 'bg-white hover:bg-[#141414]/10')}
      >
        {text}
      </button>
    ))}
  </div>
);

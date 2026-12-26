import { useId, useState } from 'react'
import { asNumber } from '../importFormat.ts'

const written = (value: number | null) => (value === null ? '' : String(Math.round(value * 100) / 100).replace('.', ','))
const same = (a: number | null, b: number | null) => a === b || (a !== null && b !== null && Math.abs(a - b) < 0.006)

interface NumberProps { label: string; value: number | null; onChange: (value: number | null) => void; hint?: string; integer?: boolean }

/** Un nombre écrit à la française : « 0,5 », « 1/2 ». Vide : inconnu. */
export function NumberField({ label, value, onChange, hint, integer }: NumberProps) {
  const [text, setText] = useState(written(value))
  const id = useId()
  const parse = (t: string) => { const n = asNumber(t); return n !== null && integer ? Math.round(n) : n }
  // La valeur peut changer ailleurs ; pendant la frappe, on garde ce qui est écrit.
  const shown = same(parse(text), value) ? text : written(value)
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} inputMode={integer ? 'numeric' : 'decimal'} autoComplete="off" value={shown}
        onChange={e => { setText(e.target.value); onChange(parse(e.target.value)) }} onBlur={() => setText(written(value))} />
      {hint && <small>{hint}</small>}
    </div>
  )
}

export function TextField({ label, value, onChange, ...rest }: { label: string; value: string; onChange: (value: string) => void } & Omit<React.ComponentProps<'input'>, 'value' | 'onChange'>) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} value={value} onChange={e => onChange(e.target.value)} {...rest} />
    </div>
  )
}

export function ChoiceField<T extends string>({ label, options, value, onChange }: { label: string; options: readonly T[]; value: T | null; onChange: (value: T | null) => void }) {
  return (
    <div className="field" role="group" aria-label={label}>
      <span className="label">{label}</span>
      <div className="chips">
        {options.map(o => <button type="button" key={o} aria-pressed={o === value} onClick={() => onChange(o === value ? null : o)}>{o}</button>)}
      </div>
    </div>
  )
}

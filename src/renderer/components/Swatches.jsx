import { tr } from '../../shared/i18n'
import { radioKeys } from '../focus-place'

export const COLORS = [tr('Blauw'), tr('Paars'), tr('Groen'), tr('Oranje'), tr('Roze'), tr('Grijs')]

// Rondjes om een kleur te kiezen.
export default function Swatches({ value, onChange, label = tr('Kleur'), values = [0, 1, 2, 3, 4, 5] }) {
  return (
    <span className="swatches" role="radiogroup" aria-label={label} onKeyDown={radioKeys}>
      {values.map((item, index) => (
        <button
          key={item}
          type="button"
          role="radio"
          aria-checked={value === item}
          tabIndex={value === item || (index === 0 && !values.includes(value)) ? 0 : -1}
          aria-label={COLORS[index]}
          title={COLORS[index]}
          data-color={index}
          onClick={() => onChange(item)}
        />
      ))}
    </span>
  )
}

import { tr } from '../../shared/i18n'
// Lege regels in een widget die nog laadt.
export default function Loading() {
  return (
    <div className="loading" role="status" aria-label={tr('Laden')}>
      <i />
      <i />
      <i />
    </div>
  )
}

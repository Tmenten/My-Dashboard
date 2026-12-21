import Icon from './Icon.jsx'

// Een leeg onderdeel zegt wat er kan komen, en hoe je begint.
export default function Empty({ icon, children, action, onAction }) {
  return (
    <div className="empty-state">
      <Icon name={icon} />
      <p>{children}</p>
      {action && <button onClick={onAction}>{action}</button>}
    </div>
  )
}

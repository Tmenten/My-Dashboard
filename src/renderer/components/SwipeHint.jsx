import Icon from './Icon.jsx'

// Wat er onder een rij tevoorschijn komt terwijl je veegt. De knoppen in de rij doen hetzelfde, dus een schermlezer slaat dit over.
export default function SwipeHint({ left, right }) {
  return [
    right && (
      <span key="right" className="swipe right" aria-hidden="true">
        <Icon name={right[0]} />
        {right[1]}
      </span>
    ),
    left && (
      <span key="left" className="swipe left" aria-hidden="true">
        {left[1]}
        <Icon name={left[0]} />
      </span>
    )
  ]
}

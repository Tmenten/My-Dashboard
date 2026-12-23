import { Component } from 'react'
import { tr } from '../../shared/i18n'
import { forget } from '../remember'
import Logo from './Logo.jsx'

// Gaat er in het scherm iets stuk, dan zie je geen lege pagina maar een weg terug. Je gegevens staan op de server.
export default class Boundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error) {
    console.error(error)
    document.getElementById('splash')?.remove()
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="app broken">
        <section className="panel" role="alert">
          <Logo />
          <h1>{tr('Dit scherm liep vast')}</h1>
          <p>{tr('Je gegevens zijn bewaard. Open de app opnieuw om verder te gaan.')}</p>
          <button
            className="filled"
            onClick={() => {
              // Lag het aan iets dat dit toestel onthield, dan begint het nu met een schone lei.
              forget()
              window.location.hash = ''
              window.location.reload()
            }}
          >
            {tr('Opnieuw openen')}
          </button>
        </section>
      </div>
    )
  }
}

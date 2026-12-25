import { render } from 'preact'
import { App } from './app.tsx'
import { loginAnswer, sendAnswer } from './wcl/auth.ts'
import './styles.css'

const root = document.getElementById('app')!
const answer = loginAnswer(location.search)
if (answer) {
  sendAnswer(answer)
  // A browser may refuse to close a window whose link to its opener was cut.
  root.textContent = 'You can close this window.'
  window.close()
} else {
  render(<App />, root)
}

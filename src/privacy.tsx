// The privacy page. Every sentence is a promise: change it with the code it describes (roadmap D12).
import { WCL_HOST } from './wcl/api.ts'

export const PrivacyView = () => (
  <section class="card privacy" aria-label="Privacy">
    <h1>Privacy</h1>
    <h2>Your combat log</h2>
    <p>
      The log is read in this browser and never sent anywhere. History is stored in this browser too, and leaves it only as a file you export yourself.
    </p>
    <h2>Warcraft Logs</h2>
    <p>
      Nothing goes to <a href={WCL_HOST} target="_blank" rel="noreferrer">Warcraft Logs</a> until you press Compare. Then it gets your login, the boss, the
      spec and which public kills to read. The boss is the only thing sent from your log. The pull's length picks the kills, but is not sent.
    </p>
    <p>
      You log in on Warcraft Logs' own page, so this app never sees your password. The login is kept in this browser until you log out or Warcraft Logs stops
      accepting it. Comparisons are kept only in the open tab, and are gone when it closes or reloads.
    </p>
    <h2>This site</h2>
    <p>
      The app has no analytics. The site is hosted on GitHub Pages and loads its fonts from Google Fonts, so GitHub and Google see your browser's requests for
      the page and the fonts.
    </p>
  </section>
)

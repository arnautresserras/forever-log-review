# RPGLogs API terms: what they mean for this plan

Read on 2026-12-24 from the text Arnau pasted from [the API terms](https://articles.fflogs.com/help/rpg-logs-api-terms-of-service). A reading by
an agent, not legal advice. Section numbers are theirs.

| Section | What it says | Effect here |
|---|---|---|
| 5d | No databases, no permanent copies, and no cached copies "longer than permitted by the cache header", unless the content owner or the law expressly permits it | Comparisons stay in memory (D6). The local cache in `fixtures/wcl/` still **conflicts**: Arnau has not decided on it. Rankings answers carry `cache-control: no-cache, private` (measured 2026-12-24) |
| 5d | No copying, modifying, derivative works, public display, or presenting content "substantially unchanged through a new channel", with the same exception | **Unclear** for names, ranks and timelines (D7). Medians and ranges are the app's own calculation, but from their content |
| 4b | Developer credentials, client IDs named among them, "may not be embedded in open source projects" | The ID stays out of the repo and is added at build time (D1). The live page shows it, as PKCE public clients are meant to |
| 2d | No "multiple accounts or credentials" | Low risk: there are two clients, one for the scripts and one for the browser, but they share one limit |
| 3d | The app needs a privacy policy that says what user information it collects and shares | The `#privacy` page (T12) |
| 1d, 6b, 6c | A descriptive client name, any attribution their documentation asks for, nothing that suggests endorsement | To add |
| 5c | A user's non-public content needs that user's consent | Use only public reports |
| 8b | On termination, delete cached and stored content | Another reason not to store |
| 2a | Commercial use needs approval | Fine: the app earns nothing |
| 2e | Respect the request limits | Fine: each user spends their own |

Display (D7) goes ahead without waiting: 3a says the APIs are for enhancing websites and 6b asks for attribution, so 5d reads as a ban on cloning the
site. Arnau accepted that risk on 2026-12-25. `no-cache` alone means "check before reusing", not "never store"; the ban on permanent copies is what
keeps comparisons in memory.

They invite questions about data use at support@rpglogs.com.

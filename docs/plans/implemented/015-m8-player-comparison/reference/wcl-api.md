# Warcraft Logs API — measured facts

Measured on 2026-12-24 with live calls to `https://forever.warcraftlogs.com`. WCL's documentation pages refuse automated reading,
so nothing here comes from them. The schema can be read by GraphQL introspection.

## Login

- Token endpoint `/oauth/token`, authorize endpoint `/oauth/authorize`, GraphQL at `/api/v2/client` and `/api/v2/user`.
- All three answer cross-origin requests from `https://arnautresserras.github.io`.
- PKCE (S256) works from a browser with a **public** client and no secret. The token works on both GraphQL endpoints, lasts
  31,104,000 s (360 days) and comes with a refresh token.
- A normal client is refused without its secret ("Check the `client_secret` parameter").
- The redirect URL must match the registered one exactly. A mismatch answers `invalid_client`, not a redirect error.
- Send `accept: application/json`; without it an error comes back as an HTML page.
- The limit is 1,000 points an hour. Two clients of one account shared it.

`.env.local` names: `clientID`, `clientSecret` (normal client, for scripts), `PKCEClientID` (public client, for the site).

## Rankings

`worldData.encounter(id).characterRankings(className: "Rogue", specName: "Subtlety", page: N)` returns JSON
`{ count, hasMorePages, rankings }`, 100 per page, about 1 point a page. `count` is the page's, not the total. Several pages fit
in one query through aliases. Refused rankings come back as `{ error }` with HTTP 200.

An entry: `name, class, spec, amount` (DPS)`, duration` (ms)`, startTime, report { code, fightID, startTime }, guild, server,
bracketData` (item level)`, faction, size`; a hidden entry has `hidden: true` and no
`server` (1 of the 1,500 read); with `includeCombatantInfo: true` also `talents, gear`.

Encounter IDs equal the combat log's for Hyjal Summit and Barrow Deeps (3491 Chillhowl, 3486 Elder Tangleclaw, 3489 Khalith,
3484 Amethrax). Onyxia is 251084 on WCL. IDs with a leading 5 (53486) returned no rankings.

Best-ranked Subtlety kill within 15% of the guild's kill time:

| Boss | Guild kill | First match | Matches in the top 2,000 |
|---|---|---|---|
| Chillhowl | 167.4 s | rank 173 | 109 |
| Elder Tangleclaw | 266.0 s | rank 273; the fifth is rank 1,064 | 24 |
| Khalith | 268.6 s | rank 136 | 70 |
| Amethrax | 214.4 s | rank 128 | 208 |

## One kill

`reportData.report(code)`: `fights(fightIDs)` and `masterData { actors, abilities }` cost 1 point. All of one player's events, with
`events(fightIDs, startTime, endTime, sourceID, dataType: All, includeResources: true, limit: 10000) { data nextPageTimestamp }`,
cost 3 points and 253 KB for a 101 s kill. `nextPageTimestamp` is null on the last page.

- A player's actor name is `First Last` and its server `PvP`, where the combat log has `First-Last-PvP-EU`. Rankings use the same form.
- `timestamp` is in ms from the report's start.
- Events name actors and abilities by number; `masterData` maps them. A spell name carries its rank: `Rupture (Rank 6)`.
- `sourceID` with `dataType: All` returns events by the player and on the player: other sources' damage and buffs are included.
- Types seen: `combatantinfo, cast, begincast, damage, heal, resourcechange, applydebuff, applydebuffstack, refreshdebuff,
  removedebuff, applybuff, applybuffstack, refreshbuff, removebuff, extraattacks,
  absorbed`.
- `cast`: `classResources: [{ amount, max, type, cost }]`, type 3 energy and type 4 combo points. The player's own, when
  `resourceActor` is 1.
- `resourcechange`: `resourceChange, resourceChangeType, waste`.
- `damage`: `amount, hitType, tick` on periodic damage. Its `classResources` describe the **target**.
- Melee is ability 1, and each swing is two events: a `cast` with `melee: true`, then its `damage` up to 27 ms later. The `cast` of a
  swing that landed has the attacker's own `classResources`, energy included, and the time the combat log gives the swing.
- A fight's events start at the pull: combo points gained before it are missing.
- `sourceID` also brings the player's own `death` and `resurrect`, but not other units' deaths.
- `combatantinfo`: `gear[].itemLevel`, `auras`, and `talentTree[] { id, rank, nodeID }`. `nodeID` is the node the combat log uses.
- `Debuffs` as a separate data type with `hostilityType: Enemies` returned nothing; the debuffs are in `All`.
- `table(dataType: Casts)` lists casts, consumables included: potions, sapper charges, dynamite.

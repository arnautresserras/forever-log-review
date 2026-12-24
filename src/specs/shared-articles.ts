// The articles of the finding kinds any spec can list, next to their checks in shared-findings.ts.
import type { DeathEvidence, HitRow, Part, Text } from '../card.ts'
import { encounterRules, tagOf } from '../core/rules.ts'
import type { SharedPull } from '../core/shared.ts'
import { and, f1, plural, sum, times } from '../format.ts'
import { excessHits, lowRankCasts, type SharedFindingRules } from './shared-findings.ts'
import type { ArticleBuilder, BaseRules, CardCtx, FindingRule } from './spec.ts'

// `casts-vs-possible` names one spell for the summary only, so a spec can leave it out.
type SharedKindRules = BaseRules & { findings: Omit<SharedFindingRules, 'casts-vs-possible'> & { 'casts-vs-possible': FindingRule } }
type Ctx = CardCtx<SharedPull, SharedKindRules>

const thousands = (n: number) => n.toLocaleString('en-GB')

function deathEvidence(c: Ctx): DeathEvidence[] {
  const { p, rules } = c
  const enc = encounterRules(rules, p.encounter_id, p.encounter)
  const tag = (h: SharedPull['deaths'][number]['recap'][number]) => tagOf(enc, h.spell_id, h.ability)
  const qualifying = p.deaths.filter((d) => d.recap.some((h) => tag(h) === 'avoidable'))
  return qualifying.map((d) => {
    const kb = d.killing_blow
    const text: Text = kb
      ? ['Killing blow: ', { spell: kb.ability }, `, ${thousands(kb.amount)} damage, ${f1(-(d.recap.at(-1)?.dt ?? 0))} s before death.`]
      : ['No creature damage in the recap.']
    return {
      at: d.at_s,
      title: qualifying.length > 1 ? `Death at ${f1(d.at_s)} s` : undefined,
      text,
      recap: d.recap.map((h) => ({
        dt: `${f1(h.dt)} s`,
        ability: h.ability,
        amount: thousands(h.amount),
        tag: tag(h) ?? (h.spell_id === null ? 'melee' : 'unclassified'),
        avoidable: tag(h) === 'avoidable',
      })),
    }
  })
}

// Red marks the abilities the avoidable-hits finding counts, whichever article carries the table.
function hitRows({ p, rules }: Ctx): HitRow[] {
  const over = new Set(excessHits(p, rules.spec.findings['avoidable-hits']).map((h) => h.ability))
  return Object.entries(p.avoidable_hits).map(([ability, h]) => ({
    ability,
    me: h.me,
    median: f1(h.raid_median),
    max: h.raid_max,
    bad: over.has(ability),
  }))
}

// `spellsOf` picks which of the spells with a cooldown the article lists. Spells in a list of their own share one
// cooldown, so they show as one entry.
export const castsArticle = <P extends SharedPull, S extends SharedKindRules>(spellsOf: (c: CardCtx<P, S>) => (string | string[])[]): ArticleBuilder<P, S> => (c) => ({
  title: c.rules.spec.findings['casts-vs-possible'].label,
  body: [spellsOf(c).flatMap((entry, i): Part[] => {
    const slot = [entry].flat()
    return [
      ...(i ? [' · '] : []),
      ...slot.flatMap((spell, j): Part[] => [...(j ? [' + '] : []), { spell }]),
      ` ${sum(slot.map((s) => c.p.casts_on_boss[s]))}/≤${c.p.possible[slot[0]] ?? 0}`,
    ]
  })],
})

export const sharedArticles: Record<Exclude<keyof SharedFindingRules, 'add-time'>, ArticleBuilder<SharedPull, SharedKindRules>> = {
  'avoidable-death': (c, f) => {
    const deaths = deathEvidence(c)
    return {
      title: `Died ${deaths.length === 1 ? `at ${f1(deaths[0].at)} s` : times(f.count)} with avoidable damage first`,
      body: [],
      deaths,
      // The table is shown once: the avoidable-hits article has it when that finding fires.
      hits: c.fired.has('avoidable-hits') ? undefined : hitRows(c),
    }
  },
  'avoidable-hits': (c) => {
    const over = excessHits(c.p, c.rules.spec.findings['avoidable-hits'])
    return {
      icons: over.map((h) => h.ability),
      title:
        over.length === 1
          ? `${over[0].me} ${over[0].ability} hits, raid median ${over[0].median}`
          : `Avoidable hits above the raid: ${over.map((h) => h.ability).join(', ')}`,
      body: [],
      hits: hitRows(c),
    }
  },
  'tank-hit-while-tank-alive': ({ p }) => {
    const hits = p.tank_hits.filter((h) => h.tank_alive !== false)
    const abilities = [...new Set(hits.map((h) => h.ability))]
    return {
      icons: abilities,
      title: `Hit by ${and(abilities)} while a tank was up`,
      body: [[hits.map((h) => `${h.ability} at ${f1(h.at_s)} s`).join(' · ') + '.']],
    }
  },
  'casts-vs-possible': castsArticle(({ rules }) => Object.keys(rules.spec.cooldowns_s)),
  'low-rank': ({ p, rules }) => {
    const low = lowRankCasts(p, rules)
    const spells = [...new Set(low.map((l) => l.spell))]
    return {
      icons: spells,
      title: `Cast below top rank: ${and(spells)}`,
      body: low.map((l) => [
        { spell: l.spell },
        ` ${plural(l.count, 'cast')} at ID ${l.id}; top rank is ${l.top.join(' or ')}.`,
      ]),
    }
  },
}

// `leftOut` names what the spec doesn't count during add time.
export const addTimeArticle = (leftOut: string): ArticleBuilder<SharedPull, BaseRules> => ({ p }, f) => ({
  title: `${f1(f.value ?? 0)} s on adds`,
  body: [[`${p.add_units.join(', ')}. Left out of ${leftOut}.`]],
})

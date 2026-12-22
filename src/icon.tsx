// The icon and tier badge every view shares. Icons are inlined into the bundle, so showing one makes
// no request and no spell name from a log leaves the browser (roadmap D12).
import type { ComponentChildren } from 'preact'
import names from './icons.json'
import type { Tier } from './specs/deep-sub/rules.ts'

const files = import.meta.glob<string>('./icons/*.jpg', { eager: true, query: '?inline', import: 'default' })
const icons: Record<string, string | undefined> = names

// Poisons carry their rank in the name; every rank shares one icon.
const base = (name: string) => name.replace(/ [IVX]+$/, '')

// The game's question mark for a name with no icon, e.g. an unclassified boss ability.
export const iconUrl = (name: string) => files[`./icons/${icons[name] ?? icons[base(name)] ?? icons.Unknown}.jpg`]

// Always next to the name it stands for, so it is decorative to a screen reader.
export const Icon = ({ name, size = 18 }: { name: string; size?: number }) => (
  <img class="icon" src={iconUrl(name)} width={size} height={size} alt="" />
)

export const Spell = ({ name, size, children }: { name: string; size?: number; children?: ComponentChildren }) => (
  <span class="spell">
    <Icon name={name} size={size} />
    <span>{children ?? name}</span>
  </span>
)

// Each tier has its own shape, so it reads without colour.
const glyphs: Record<Tier, ComponentChildren> = {
  FIX: <path stroke-width="2.4" d="M2.5 2.5l7 7M9.5 2.5l-7 7" />,
  WATCH: <path d="M6 1.2L11.2 10.8H.8zM6 5v2.4M6 9.1v.1" />,
  INFO: <path d="M6 .8a5.2 5.2 0 1 0 0 10.4A5.2 5.2 0 1 0 6 .8zM6 5.6v2.9M6 3.4v.1" />,
}

// `quiet` is for a count of zero: the badge stays in place but stops asking for attention.
export const TierChip = ({ tier, text = tier, quiet }: { tier: Tier; text?: string; quiet?: boolean }) => (
  <span class={`chip ${tier.toLowerCase()}${quiet ? ' none' : ''}`}>
    <svg class="glyph" width={12} height={12} viewBox="0 0 12 12" aria-hidden="true">
      {glyphs[tier]}
    </svg>
    {text}
  </span>
)

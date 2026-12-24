// Every spec by ID.
import type { SharedPull } from '../core/shared.ts'
import { beastMastery } from './beast-mastery/index.ts'
import { deepSub } from './deep-sub/index.ts'
import { enhancement } from './enhancement/index.ts'
import type { BaseRules, SharedTimeline, SpecModule } from './spec.ts'

// Shared code only hands a spec the pulls that spec built, so its own pull type is erased here and
// nowhere else.
const erased = <P extends SharedPull, S extends BaseRules, T extends SharedTimeline>(spec: SpecModule<P, S, T>) => spec as unknown as SpecModule

export const specs = { 'deep-sub': erased(deepSub), enhancement: erased(enhancement), 'beast-mastery': erased(beastMastery) }

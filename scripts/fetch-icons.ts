// Downloads the icon of every spell the app names into src/icons/ and writes src/icons.json (name →
// icon file). Run it after adding a spell to a rules file; the result is committed and bundled, so the
// app itself never requests an icon. Sends only the spell IDs below and in the rules files.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { loadBeastMasteryRules, loadEnhancementRules, loadRules } from './rules.ts'

const TOOLTIP = 'https://nether.wowhead.com/forever/tooltip/spell/'
const IMAGE = 'https://render.worldofwarcraft.com/us/icons/56/'
const DIR = 'src/icons'

// Spells a reviewed player's log can name that no rules file gives an ID. Poisons are keyed without their rank.
const EXTRA: Record<string, number> = {
  'Deadly Poison': 11354,
  'Instant Poison': 11337,
  'Windfury Totem': 10610,
  'Boot Knife': 1329285,
  Ruthlessness: 14156,
  Initiative: 13976,
  'Sinister Strike': 11294,
  Ambush: 11269,
  Backstab: 25300,
  Eviscerate: 11300,
  'Slice and Dice': 6774,
  'Expose Armor': 11198,
  'Kidney Shot': 8643,
  'Cheap Shot': 1833,
  Gouge: 11286,
  Kick: 1769,
  Feint: 25302,
  Blind: 2094,
  Distract: 1725,
  Stealth: 1787,
  Sprint: 11305,
  Evasion: 5277,
  'Cold Blood': 14177,
  'Adrenaline Rush': 13750,
  'Blade Flurry': 13877,
  'Maelstrom Ready!': 408501,
  Flurry: 16257,
  'Improved Stormstrike': 1238931,
  'Lightning Shield': 10432,
  'Water Shield': 408510,
  'Frost Shock': 10473,
  'Windfury Weapon': 16362,
  'Flametongue Attack': 10444,
  'Lucky Shovelnose Snout': 1315844,
  'Ghost Wolf': 1238640,
  'Healing Wave': 10396,
  'Lesser Healing Wave': 10468,
  'Chain Heal': 10623,
  Riptide: 1239243,
  Purge: 8012,
  "Nature's Swiftness": 16188,
  'Call of the Elements': 66842,
  'Call of the Ancestors': 66843,
  'Totemic Call': 437009,
  'Totemic Recall': 36936,
  'Searing Totem': 10438,
  'Stoneskin Totem': 10408,
  'Strength of Earth Totem': 10442,
  'Frost Resistance Totem': 10479,
  'Mana Spring Totem': 10497,
  'Mana Tide Totem': 17359,
  'Poison Cleansing Totem': 8166,
  'Disease Cleansing Totem': 8170,
  'Tremor Totem': 8143,
  'Earthbind Totem': 2484,
  'Auto Shot': 75,
  'Multi-Shot': 2643,
  Volley: 14295,
  'Concussive Shot': 5116,
  'Raptor Strike': 14266,
  'Wing Clip': 14268,
  'Frost Trap': 13809,
  Flare: 1543,
  Intimidation: 19577,
  'Feign Death': 5384,
  'Trueshot Aura': 20906,
  'Aspect of the Hawk': 14322,
  'Aspect of the Cheetah': 5118,
  'Aspect of the Pack': 13159,
  'Aspect of the Monkey': 13163,
  'Aspect of the Beast': 13161,
  'Aspect of the Wild': 20190,
  'Aspect of the Viper': 34074,
  'Call Pet': 883,
  'Dismiss Pet': 2641,
  'Revive Pet': 982,
  'Mend Pet': 13544,
  'Feed Pet': 6991,
  'Eureka!': 1259812,
  "Elune's Light": 1259799,
  Berserking: 20554,
  'Frenzy Potion': 1251936,
  'Major Frenzy Potion': 1251940,
  'Greater Frenzy Potion': 1251937,
  'Superior Frenzy Potion': 1251938,
  'Potion of Beast Slaying': 1252559,
  'Nature Protection': 17546,
  'Major Healthstone': 11732,
  'Goblin Sapper Charge': 13241,
  'Dense Dynamite': 23063,
  'Ez-Thro Dynamite': 23000,
  'EZ-Thro Thorium Grenade': 1269330,
  'Dark Rune': 27869,
  'Demonic Rune': 16666,
  'Behemoth Bone': 1315849,
  'Magical Awareness': 1297774,
  'Elixir of the Mongoose': 17538,
  'First Aid': 18610,
  'Powerful Anti-Venom': 23787,
  'Field Repair Bot 74A': 22700,
  Defibrillate: 22999,
  'Putrescent Aura': 1295490,
  'Shatter Curse': 1299026,
}

// Names that are not spells, and spells whose own icon is the game's "temp" placeholder or missing from IMAGE.
const FIXED: Record<string, string> = {
  Unknown: 'inv_misc_questionmark',
  Rogue: 'classicon_rogue',
  Subtlety: 'ability_stealth',
  Shaman: 'classicon_shaman',
  Enhancement: 'spell_nature_lightningshield',
  Hunter: 'classicon_hunter',
  'Beast Mastery': 'ability_hunter_beasttaming',
  Pet: 'ability_hunter_pet_cat',
  Hawks: 'ability_hunter_pet_owl',
  Maelstrom: 'spell_shaman_maelstromweapon',
  Mana: 'inv_potion_76',
  Melee: 'ability_meleedamage',
  Energy: 'spell_shadow_shadowworddominate',
  'Combo points': 'ability_druid_disembowel',
  Death: 'inv_misc_bone_humanskull_01',
  Tank: 'ability_warrior_defensivestance',
  'Spell rank': 'inv_misc_book_09',
  'Cast count': 'inv_misc_pocketwatch_01',
  'Combat log': 'inv_misc_book_09',
  'Healing Potion': 'inv_potion_54',
  'Restore Mana': 'inv_potion_76',
  'Thistle Tea': 'inv_drink_milk_05',
  'Restore Energy': 'inv_drink_milk_05',
  'Lesser Mana Oil': 'inv_potion_99',
  'Fiery Weapon': 'spell_fire_immolation',
  'Ruinous Blight': 'spell_nature_corrosivebreath',
  'Unstable Amethyst': 'inv_misc_gem_amethyst_02',
}

async function get(url: string): Promise<Response> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res
}

const { spec, encounters } = loadRules()
const specs = [loadBeastMasteryRules().spec, loadEnhancementRules().spec, spec]
const ids: Record<string, number> = { ...EXTRA }
for (const s of specs) for (const [name, [id]] of Object.entries(s.top_rank)) ids[name] = id
// An encounter keyed by name has no spell ID that a log confirmed (plan 011 D7).
for (const [key, e] of Object.entries(encounters)) {
  if (!/^\d+$/.test(key)) continue
  for (const [id, a] of Object.entries(e.abilities)) ids[a.name] = Number(id)
}

const found = await Promise.all(
  Object.entries(ids)
    .filter(([name]) => !(name in FIXED))
    .map(async ([name, id]) => {
      const { icon } = (await (await get(TOOLTIP + id)).json()) as { icon?: string }
      if (!icon || !/^[a-z0-9_-]+$/.test(icon)) throw new Error(`No icon for ${name} (${id})`)
      if (icon === 'temp') throw new Error(`${name} (${id}) has a placeholder icon; add it to FIXED`)
      return [name, icon]
    }),
)
const icons: Record<string, string> = Object.fromEntries([...Object.entries(FIXED), ...found].sort(([a], [b]) => (a < b ? -1 : 1)))

// Everything is downloaded before the folder is touched, so a failed run leaves it as it was.
const files = await Promise.all(
  [...new Set(Object.values(icons))].map(async (icon) => ({
    file: `${icon}.jpg`,
    data: new Uint8Array(await (await get(`${IMAGE}${icon}.jpg`)).arrayBuffer()),
  })),
)
mkdirSync(DIR, { recursive: true })
for (const f of readdirSync(DIR)) if (!files.some((x) => x.file === f)) rmSync(`${DIR}/${f}`)
for (const { file, data } of files) writeFileSync(`${DIR}/${file}`, data)
writeFileSync('src/icons.json', `${JSON.stringify(icons, null, 2)}\n`)
console.log(`${Object.keys(icons).length} names, ${files.length} icons`)

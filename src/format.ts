// Number and list wording that the summary, the cards and the specs share.
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
export const mean = (xs: number[]) => sum(xs) / xs.length
export const f1 = (x: number) => x.toFixed(1)
export const f2 = (x: number) => x.toFixed(2)
export const pct1 = (x: number) => `${f1(x)}%`
// A share of 1 as a whole %.
export const ratio = (x: number) => `${Math.round(x * 100)}%`
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
export const range = (xs: number[]) => {
  const lo = Math.min(...xs)
  const hi = Math.max(...xs)
  return lo === hi ? f1(lo) : `${f1(lo)}–${f1(hi)}`
}
export const and = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`)
export const times = (n: number) => ['once', 'twice'][n - 1] ?? `${n} times`
export const secondsSpan = (from: number, to: number) => `${f1(from)}–${f1(to)} s`

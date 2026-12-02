// blow's name helpers, copied byte-exact from the shared cards.ts (blowName, blowLender) so the main bundle need
// not load cards.ts. Keep them in step with cards.ts if it changes.
import { landing } from './share'

/** A typed name cut to a width of 8: a wide or fullwidth character counts 2 and anything else 1 (so 4 CJK or 8
 *  Latin characters). */
export function blowName(raw: string | null | undefined): string {
  const s = (raw || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim()
  let w = 0
  let out = ''
  for (const ch of s) {
    w += /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦\u{20000}-\u{3FFFD}]/u.test(ch) ? 2 : 1
    if (w > 8) break
    out += ch
  }
  return out.trim()
}
/** blow: the lender's name (?n=, cut by blowName), when this visit is a recipient's; '' when absent or empty */
export function blowLender(): string {
  if (!landing.recipient) return ''
  return blowName(new URLSearchParams(location.search).get('n'))
}

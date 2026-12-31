import { CASES } from './requests'
import { HELDOUT } from './heldout'
import { extract } from '../src/engine/extract'
import { lockAll } from '../src/engine/lock'
import { fieldState } from '../src/engine/derive'
import { norm } from '../src/engine/text'

function score(name: string, cases: typeof CASES) {
console.log(`\n== ${name}`)
let gap = 0, found = 0, term = 0, termFound = 0, st = 0, stOk = 0, conf = 0, exact = 0
for (const c of cases) {
  const { items } = lockAll(extract(c.text), { id: 'request', text: c.text })
  const notes: string[] = []
  for (const f of c.gaps) { gap++; if (fieldState(f, items) !== 'confirmed') found++; else notes.push(`gap wrongly confirmed: ${f} (${items.filter(i => i.field === f).map(i => i.quote)})`) }
  for (const t of c.terms) { term++; if (items.some(i => i.label === 'unclear' && norm(i.quote).includes(norm(t)))) termFound++; else notes.push(`vague term missed: ${t}`) }
  for (const f of c.stated) { st++; if (fieldState(f, items) === 'confirmed') stOk++; else notes.push(`stated but not confirmed: ${f} (${items.filter(i => i.field === f).map(i => i.quote + ' / ' + i.reasons)})`) }
  for (const i of items) if (i.label === 'confirmed') { conf++; if (c.text.slice(i.start, i.end) === i.quote) exact++ }
  console.log(`${notes.length ? '-' : 'ok'}  ${c.id}${notes.map(n => '\n      ' + n).join('')}`)
}
const pc = (a: number, b: number) => `${a}/${b} (${Math.round(100 * a / b)}%)`
console.log(`\nPlanted gaps found        ${pc(found, gap)}\nVague terms flagged       ${pc(termFound, term)}\nStated facts recognised   ${pc(stOk, st)}\nConfirmed items with an exact quote ${pc(exact, conf)}`)
}
score('Set A: used while fixing the rules', CASES)
score('Set B: written after the rules were finished', HELDOUT)

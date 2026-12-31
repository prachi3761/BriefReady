import type { Candidate, Field, ItemType } from './types'
import { overlaps, sentenceCase, type Span } from './text'
import { REFERENCE, VAGUE } from './vague'

/**
 * Rule-based extractor. It proposes candidates with exact quotes; it never decides that something is
 * Confirmed on its own. Every candidate goes through the Evidence Lock (lock.ts) afterwards.
 */

const NUM = '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty)'
const PRIMARY: [string, string][] = [
  ['(?:e-?commerce|online|web) (?:store|shop)|e-?commerce (?:website|site|platform)|online store', 'Online store'],
  ['landing page', 'Landing page'],
  ['mobile app(?:lication)?|android app(?:lication)?|ios app(?:lication)?|phone app', 'Mobile app'],
  ['web ?app(?:lication)?', 'Web app'],
  ['portfolio (?:website|site)|portfolio', 'Portfolio website'],
  ['web ?site|web site|site|web page|webpage', 'Website'],
  ['app(?:lication)?', 'App'],
  ['logos?', 'Logo'], ['posters?', 'Poster'], ['flyers?|fliers?|leaflets?', 'Flyer'], ['brochures?', 'Brochure'],
  ['banners?', 'Banner'], ['business cards?|visiting cards?', 'Business card'], ['invitations?|invite cards?', 'Invitation'],
  ['promo(?:tional)? videos?|explainer videos?|videos?|reels?', 'Video'],
  ['presentations?|slide decks?|pitch decks?|ppt', 'Presentation'], ['social media (?:posts|creatives)|insta(?:gram)? (?:posts?|creatives|stories)', 'Social media posts'],
  ['software|portal|platform|management system|crm|erp', 'Software system']
]
const SECONDARY: [string, string][] = [
  ['dashboards?', 'Dashboard'], ['admin (?:panel|page|area)', 'Admin panel'], ['chat ?bots?', 'Chatbot'],
  ['blogs?', 'Blog'], ['newsletters?(?: sign-?ups?)?', 'Newsletter'], ['menu cards?', 'Menu card']
]
const FEATURES: [string, string][] = [
  ['(?:email |newsletter |volunteer )?sign[- ]?up form', ''], ['(?:contact|enquiry|inquiry|feedback|registration|admission|application|lead|quote request) forms?', ''],
  ['(?:online |table |appointment |slot |room |ticket )?(?:booking|bookings|reservations?|appointments?)(?: system| calendar| form)?', ''],
  ['(?:online |card |upi |razorpay |stripe )?payments?(?: gateway| integration| options?)?|checkout|pay online|pay by card', ''],
  ['(?:user |customer |student |member |google |social )?(?:log-?in|sign-?in|sign[- ]?ups?|accounts?)(?: page| system)?', ''],
  ['search(?: bar| box| filters?)?', ''], ['(?:photo |image |project |product )?gallery', ''],
  ['(?:google )?maps?(?: location)?|location map', ''], ['whats ?app (?:button|chat|link|integration)', ''],
  ['live chat|chat support|chat feature|chat', ''], ['shopping cart|cart|wish ?list', ''], ['(?:online |food )?(?:ordering|orders)(?: online)?|order online|home delivery', ''],
  ['order tracking|delivery tracking|track (?:their |my )?orders?', ''], ['(?:customer )?(?:reviews?|testimonials?|ratings?)', ''],
  ['(?:push |email |sms )?(?:notifications?|reminders?|alerts?)', ''], ['dark mode', ''], ['(?:google )?analytics', ''],
  ['(?:social media|instagram|facebook) (?:links?|feed|icons?|integration)', ''], ['file uploads?|upload (?:files|documents|photos)', ''],
  ['multi-?language|language (?:switch|toggle|options?)', ''], ['faqs?(?: section| page)?', ''], ['(?:online )?donations?(?: button| form)?', ''],
  ['(?:product |service )(?:list(?:ing)?|catalog(?:ue)?)', ''], ['(?:event |class )?(?:calendar|schedule|timetable)', ''],
  ['(?:discount |coupon )codes?', ''], ['invoices?|invoicing|billing', ''], ['attendance(?: tracking)?', ''], ['price list|pricing table', '']
]
const PAGE = '(?:home(?: ?page)?|about(?: us)?|services?|contact(?: us)?|menu|gallery|products?|blog|pricing|faqs?|team|portfolio|shop|events?|admissions?|projects?|testimonials?|courses?|rooms?|work|careers?|donate)(?: pages?)?'
const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
const DAY = `(?:\\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MONTH}(?:,? \\d{4})?|${MONTH} \\d{1,2}(?:st|nd|rd|th)?(?:,? \\d{4})?|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4})(?![\\w/])`
const CUE = '(?:by|before|until|till|on or before|no later than|not later than|latest by|deadline(?: is|:)?|due(?: on| by| date is)?|deliver(?:ed|y)?(?: by| on)?|launch(?:ed|ing)?(?: on| by| date(?: is)?)?|go[- ]live(?: date)?(?: is| on| by)?|go(?:es)? live(?: on| by)?|live (?:by|on)|ready (?:by|on|before)|finish(?:ed)?(?: by)?|complete[d]?(?: by)?|needed? (?:it )?(?:by|on|before))'
const MONEY = '(?:(?:₹|rs\\.?|inr|\\$|usd|€|eur|£|gbp)\\s?\\d[\\d,.]*(?:\\s?(?:-|to|–)\\s?(?:₹|rs\\.?|\\$|€|£)?\\s?\\d[\\d,.]*)?\\s?(?:k|lakhs?|lacs?|crores?)?\\b|\\d[\\d,.]*(?:\\s?(?:-|to|–)\\s?\\d[\\d,.]*)?\\s?(?:k|lakhs?|lacs?|rupees|inr|usd|dollars|euros?|pounds)\\b)'
const ASSET = "(?:content|text|copy|write-?ups?|photos?|photographs?|images?|pictures?|pics|logos?|videos?|materials?|menu details|details|information|info|brand assets?|product data|prices?)"
const GIVE = '(?:send|provide|share|give|supply|write|upload|handle|arrange|prepare|take|shoot|email|deliver|create|source|do)'

interface Opts { /** Answers to a deadline question need no "by". */ deadlineHint?: boolean }

export function extract(text: string, opts: Opts = {}): Candidate[] {
  const out: (Candidate & Span)[] = []
  const T = text.replace(/[\u2018\u2019]/g, "'")
  const each = (re: string | RegExp, fn: (m: RegExpMatchArray & { index: number }) => void) => {
    const r = typeof re === 'string' ? new RegExp(`(?<![\\w-])(?:${re})(?![\\w])`, 'gi') : re
    for (const m of T.matchAll(r)) fn(m as never)
  }
  const taken = (s: Span, fields?: Field[]) => out.some(o => overlaps(o, s) && (!fields || fields.includes(o.field)))
  const add = (type: ItemType, field: Field, start: number, end: number, claim = '', extra: Partial<Candidate> = {}) => {
    while (end > start && /[\s,;:.!?]/.test(T[end - 1])) end--
    const quote = text.slice(start, end)
    if (!quote.trim()) return
    out.push({ type, field, claim: claim || sentenceCase(quote), quote, at: start, start, end, origin: 'rules', ...extra })
  }
  const before = (i: number, n = 45) => T.slice(Math.max(0, i - n), i).split(/[.!?\n;]/).pop()!

  // Scope: page counts, page names, sizes ---------------------------------------------------------
  each(`(?:(around|about|approximately|approx\\.?|roughly|maybe|at least|up to|max(?:imum)?)\\s)?${NUM}(?:\\s?(?:-|–|to|or)\\s?${NUM})?[\\s-]*(?:pages?|pager|screens?|slides?|concepts?|sections?|posts?|designs|versions|variations)`, m => {
    if (/\b(?:old|existing|current|previous)\b[^.\n]*$|\bhad\s(?:\w+\s)?$/i.test(before(m.index, 90))) return
    const list = T.slice(m.index + m[0].length).match(/^\s?(?::|\(|-)\s?[A-Z][^.\n;)]*,[^.\n;)]*/)
    if (list && !/\b(?:by|we|i|you|with|need|will)\b/i.test(list[0])) m[0] = T.slice(m.index, m.index + m[0].length + list[0].length)
    const range = /\d\s?(?:-|–|to|or)\s?\d|\b(?:to|or)\b/.test(m[0])
    const fuzzy = m[1] && !/up to|max/i.test(m[1])
    add('constraint', 'scope', m.index, m.index + m[0].length, '', fuzzy || range ? { suggested: 'unclear', reason: range ? 'A range, not one number.' : 'An estimate, not a fixed number.' } : {})
  })
  each('(?:single|one)[- ]page(?:r)?', m => { const s = { start: m.index, end: m.index + m[0].length }; if (!taken(s)) add('constraint', 'scope', s.start, s.end) })
  each('(?:a few|few|some|several|a couple of|couple of|many|multiple|all the|usual|basic)\\s(?:pages|screens|sections|slides)', m =>
    add('constraint', 'scope', m.index, m.index + m[0].length, '', { suggested: 'unclear', reason: 'No number or page names given.' }))
  each('(?:pages?|sections?|screens?)\\s?(:|-|like|such as|are|should be|will be|\\(|needed:|for)\\s?([^.\\n;)]+)', m => {
    const list = m[2]
    if (!new RegExp(PAGE, 'i').test(list) || !/,|\band\b|&/.test(list)) return
    const stop = list.search(/\s(?:with|where|so that|by|before|but)\s/i)
    const len = m[0].length - (stop >= 0 ? list.length - stop : 0)
    const eg = /like|such as/i.test(m[1])
    if (!taken({ start: m.index, end: m.index + len }, ['scope'])) add('constraint', 'scope', m.index, m.index + len, '', eg ? { suggested: 'unclear', reason: 'These are examples, not a full list.' } : {})
  })
  each(`${PAGE}(?:(?:\\s?,\\s?(?:and\\s)?|\\s?&\\s?|\\s(?:and|\\+)\\s|\\s?/\\s?)(?:an?\\s|the\\s|our\\s)?${PAGE}){2,}`, m => {
    const s = { start: m.index, end: m.index + m[0].length }
    if (!taken(s, ['scope']) && /home|about|contact/i.test(m[0])) add('constraint', 'scope', s.start, s.end, `Pages: ${text.slice(s.start, s.end)}`)
  })
  each(/(?<!\w)[A-Z]\w+(?:\s[A-Z]\w+)?(?:\s?,\s?(?:and\s)?[A-Z]\w+(?:\s[A-Z]\w+)?)*(?:\s(?:and|&)\s[A-Z]\w+)\spages(?!\w)/g, m => {
    const s = { start: m.index, end: m.index + m[0].length }
    if (!taken(s, ['scope'])) add('constraint', 'scope', s.start, s.end, `Pages: ${text.slice(s.start, s.end)}`)
  })
  each(`${NUM}[\\s-]*(?:seconds?|secs?|minutes?|mins?)(?:\\slong)?|(?:a[0-6]|\\d+\\s?x\\s?\\d+\\s?(?:px|cm|mm|inch(?:es)?|ft)?)(?:\\ssize)?`, m => add('constraint', 'scope', m.index, m.index + m[0].length))

  // Deliverables ----------------------------------------------------------------------------------
  const REF = /\b(?:current|existing|old|previous|competitor'?s?|friend'?s?|other|another|his|her|their)\s(?:\w+\s)?$/i
  const LIKE = /\b(?:like|similar to|inspired by|same as|from|using|on|via|visit|see)\s(?:\w+'?s?\s){0,2}$/i
  const REDO = /\b(?:redesign|redo|revamp|rebuild|update|fix|improve|refresh|remake|rework|migrate|modify|change)\b/i
  const NOHAVE = /\b(?:don't|do not|doesn't|does not|never)\s(?:\w+\s)?(?:have|had)\s(?:an?\s|any\s|our\s)?(?:\w+\s)?$/i
  const HAVE = /\b(?:already|currently|do)\s(?:have|own|run|use)\s(?:an?\s|our\s|one\s)?(?:\w+\s)?$/i
  const seenDeliverable = new Set<string>()
  const deliver = (list: [string, string][]) => list.forEach(([re, claim]) => each(re, m => {
    const s = { start: m.index, end: m.index + m[0].length }
    if (taken(s, ['deliverable', 'scope']) && !/landing page/i.test(m[0])) return
    if (/^(?:site|website|app)$/i.test(m[0]) && /['’]s\s$/.test(T.slice(0, m.index).slice(-3))) return
    const b = before(m.index)
    if (NOHAVE.test(b)) { add('context', 'audience', m.index - b.match(NOHAVE)![0].length, s.end, '', {}); return }
    if (HAVE.test(b)) { const st = m.index - b.match(HAVE)![0].length; add('context', 'audience', st, s.end, sentenceCase(text.slice(st, s.end))); return }
    if (/\bfor\s(?:the|our|my|this)\s$/i.test(b) && out.some(o => o.field === 'deliverable')) return
    if ((REF.test(b) || LIKE.test(b)) && !REDO.test(b)) return
    if (seenDeliverable.has(claim)) return
    // "a wedding invitation website": the first noun only describes the second.
    if (/^\s(?:web ?site|site|app|page|system|portal|store|shop|template)\b/i.test(T.slice(s.end)) && !/website|app$/i.test(m[0])) return
    // "use the club logo": something the client has, not something to make.
    if (/^(?:logo|video|banner|poster|brochure|photo)/i.test(m[0]) && /\b(?:use|using|include|including|add|put|place|show|with|has|have|send|share|attach\w*)\s(?:\w+\s){0,3}$/i.test(b)) {
      const lead = b.match(/\b(?:use|using|include|including|add|put|place|show|with|has|have|send|share|attach\w*)\s(?:\w+\s){0,3}$/i)![0].length
      if (!REDO.test(b) && (!/^(?:with|has|have)/i.test(b.slice(-lead)) || out.some(o => o.field === 'deliverable'))) { add('constraint', 'constraints', m.index - lead, s.end); return }
    }
    // "a video on the website": one mention inside another deliverable's sentence is still quoted, a person decides.
    seenDeliverable.add(claim)
    const near = b.split(/,|\sand\s/i).pop()!
    const asked = REDO.test(near) ? `${sentenceCase(near.match(REDO)![0].toLowerCase())} ${claim.toLowerCase()}` : claim
    const mod = asked === claim && /^(?:website|app|software system|web app|mobile app|dashboard)$/i.test(claim) ? b.match(/(?:^|\s)(?:an?|my|our|the|new)\s((?:[a-z][\w-]*\s){1,3})$/i)?.[1] : undefined
    if (mod && !VAGUE.some(v => { v.re.lastIndex = 0; return v.re.test(mod) }) && !/\b(?:new|small|page|pages|own|and|or|for|of|with|to|is|are|not|no|very|really|single|full|proper|mobile)\b/i.test(mod)) add('deliverable', 'deliverable', s.start - mod.length, s.end)
    else if (asked !== claim) add('deliverable', 'deliverable', m.index - (near.length - near.search(REDO)), s.end, asked)
    else add('deliverable', 'deliverable', s.start, s.end, claim)
  }))
  deliver(PRIMARY)
  if (!out.some(o => o.field === 'deliverable')) { // "our old website ... we want a new one"
    const old = T.match(/\b(?:old|current|existing|previous)\s(website|site|app|logo|brochure|store|dashboard)\b/i)
    if (old) each('(?:an?\\s)?new one', m => { if (!out.some(o => o.field === 'deliverable')) add('deliverable', 'deliverable', m.index, m.index + m[0].length, `New ${old[1].toLowerCase()}`) })
  }
  const hasPrimary = out.some(o => o.field === 'deliverable')
  if (!hasPrimary) deliver(SECONDARY)

  // Dates -----------------------------------------------------------------------------------------
  each(`(?:(${CUE})\\s?:?\\s?(?:the\\s)?)?(${DAY})`, m => {
    const numeric = m[2].match(/^(\d{1,2})[/.-](\d{1,2})[/.-]/)
    const ambiguous = numeric && +numeric[1] <= 12 && +numeric[2] <= 12 && numeric[1] !== numeric[2]
    const cue = m[1] || opts.deadlineHint || new RegExp(`(?:deadline|due|deliver|launch|ready|finish|complete|need)[^.\\n]{0,40}$`, 'i').test(before(m.index)) ||
      /^\s?(?:is|as)?\s?(?:the|our|my|a)?\s?(?:hard\s)?(?:deadline|launch|due date)/i.test(T.slice(m.index + m[0].length))
    const event = !m[1] && /\b(?:open(?:s|ing)?|event|starts?|wedding|exam|festival|inaugurat\w+|held|happening|scheduled|exhibition)\b[^.\n]{0,25}$/i.test(before(m.index))
    if (!ambiguous && new RegExp(`(?<!\\w)${GIVE}\\s[^.\\n]*?${ASSET}(?!\\w)[^.\\n]*$`, 'i').test(before(m.index, 120)) && !/\b(?:launch|live|deadline|deliver\w*|ready|finish)\b/i.test(m[1] ?? '')) {
      add('date', 'content', m.index, m.index + m[0].length, `Content ${text.slice(m.index, m.index + m[0].length)}`); return
    }
    if (ambiguous) add('date', 'deadline', m.index, m.index + m[0].length, '', { suggested: 'unclear', reason: 'Day and month could be swapped.' })
    else if (cue && !event) add('date', 'deadline', m.index, m.index + m[0].length, (/^before/i.test(m[0]) ? 'Before ' : '') + text.slice(m.index + (m[0].length - m[2].length), m.index + m[0].length))
    else add('date', 'deadline', m.index, m.index + m[0].length, '', { suggested: 'unclear', reason: 'A date is given, but not as the deadline.' })
  })
  each(`(?:(?:by|before|until|till|in|within|over)\\s(?:the\\s)?)?(?:(?:next|this|coming)\\s(?:week(?:end)?|month|year|quarter|monday|tuesday|wednesday|thursday|friday|saturday|sunday|${MONTH})|(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|tomorrow|tonight|today|(?:the\\s)?weekend)`, m => {
    const s = { start: m.index, end: m.index + m[0].length }
    if (!taken(s, ['deadline']) && (/^(?:by|before|until|till|in|within|over)\s/i.test(m[0]) || opts.deadlineHint || /\b(?:need|deliver|ready|finish|launch|live|done|complete|want)\b[^.\n]*$/i.test(before(m.index, 80))))
      add('date', 'deadline', s.start, s.end, '', { suggested: 'unclear', reason: 'Relative to when it was written. No calendar date.' })
  })
  each(`(?:(?:in|within|under|max(?:imum)?)\\s)?(?:the next\\s|about\\s|around\\s|maybe\\s)?(?:a|${NUM}(?:\\s?(?:-|–|to|or)\\s?${NUM})?|a couple of|a few|couple of|few)[\\s-](?:hours?|days?|weeks?|months?|fortnights?)(?:'\\s?time)?`, m => {
    const s = { start: m.index, end: m.index + m[0].length }
    const cue = /^(?:in|within|under|max)/i.test(m[0]) || opts.deadlineHint || /\b(?:need|deliver|ready|finish|done|complete|deadline|timeline|have)\b[^.\n]*$/i.test(before(m.index, 60))
    if (!taken(s) && cue && !/support|maintenance|free|times a|every|per/i.test(T.slice(m.index - 12, s.end + 14))) add('date', 'deadline', s.start, s.end, '', { suggested: 'unclear', reason: 'A length of time with no start date.' })
  })
  each(`(${CUE}\\s(?:the\\s)?|end of\\s|mid[- ]|early\\s|late\\s|in\\s)(?:(?:end|middle|start|first week|second week|last week) of\\s)?(?:the\\s)?(${MONTH}|month|year|diwali|holi|christmas|new year|eid)(?:\\s\\d{4})?`, m => {
    const s = { start: m.index, end: m.index + m[0].length }
    if (!taken(s, ['deadline'])) add('date', 'deadline', s.start, s.end, '', { suggested: 'unclear', reason: 'No exact day given.' })
  })

  // Budget ----------------------------------------------------------------------------------------
  each(new RegExp(`(?:(?<!\\w)(?:budget|cost|price|spend|pay|under|within|below|up ?to|max(?:imum)?|around|about|approx\\w*)(?!\\w)[^.\\n,;]{0,28}?)?(?<![\\w.])${MONEY}`, 'gi'), m => {
    const range = /\d\s?k?\s?(?:-|–|to)\s?(?:₹|rs\.?|\$|€|£)?\s?\d/i.test(m[0])
    const isPrice = !/budget|spend|pay|under|within|below|up ?to|max/i.test(m[0] + before(m.index) + T.slice(m.index + m[0].length, m.index + m[0].length + 18))
    add('constraint', 'budget', m.index, m.index + m[0].length, '', range ? { suggested: 'unclear', reason: 'A range, not one figure.' } : isPrice ? { suggested: 'unclear', reason: 'An amount is given, but not clearly as the budget.' } : {})
  })

  each("(?:(?:have|has|is)(?:n't| not)(?: yet)? (?:fixed|decided|set|finali[sz]ed) (?:a |the |our )?budget|no (?:fixed |set )?budget(?: yet)?|budget (?:is )?(?:not (?:fixed|decided)|flexible|open|negotiable))", m => add('constraint', 'budget', m.index, m.index + m[0].length, '', { suggested: 'unclear', reason: 'The client has no figure yet.' }))

  // Who provides content --------------------------------------------------------------------------
  each(new RegExp(`(?<!\\w)(?:i|we|my \\w+|our (?:\\w+\\s)?\\w+|the (?:\\w+\\s)?(?:client|team|office|staff|manager|owner))(?:'ll| will| can| shall| are going to|'re going to)\\s(?:\\w+ly\\s|also\\s)?${GIVE}\\s[^.,;\\n]*?(?<!\\w)${ASSET}(?!\\w)(?:\\s?(?:,|and|&|,\\s?and)\\s?(?:the\\s|all\\s|our\\s|my\\s)?(?:\\w+\\s)?${ASSET}(?!\\w))*`, 'gi'), m => add('responsibility', 'content', m.index, m.index + m[0].length))
  each(new RegExp(`(?<!\\w)(?:you|your team|the developer|the designer|the freelancer)(?:'ll| will| should| need to| must| have to| can)?\\s${GIVE}\\s[^.,;\\n]*?(?<!\\w)${ASSET}(?!\\w)(?:\\s?(?:,|and|&)\\s?(?:the\\s)?(?:\\w+\\s)?${ASSET}(?!\\w))*`, 'gi'), m => add('responsibility', 'content', m.index, m.index + m[0].length))
  each(new RegExp(`(?<!\\w)(?:all\\s)?(?:the\\s)?${ASSET}(?:\\s?(?:,|and|&)\\s?(?:the\\s)?${ASSET})*\\s(?:will be|is|are|to be)\\s(?:provided|supplied|sent|written|shared|given|done)(\\sby\\s(?:us|me|you|our\\s(?:\\w+\\steam|\\w+)|my\\s\\w+|your\\s\\w+|the\\s(?:\\w+\\steam|\\w+)|\\w+))?`, 'gi'), m => {
    if (!taken({ start: m.index, end: m.index + m[0].length }, ['content'])) add('responsibility', 'content', m.index, m.index + m[0].length, '', m[1] ? {} : { suggested: 'unclear', reason: 'It does not say who will provide it.' })
  })
  each(new RegExp(`(?<!\\w)${ASSET}(?:\\s(?:and|&)\\s${ASSET})?\\s(?:(?:is|are|will be)\\s)?(?:by|from)\\s(?:us|me|you|our\\s\\w+|my\\s\\w+)(?!\\w)`, 'gi'), m => {
    if (!taken({ start: m.index, end: m.index + m[0].length }, ['content'])) add('responsibility', 'content', m.index, m.index + m[0].length)
  })
  each(new RegExp(`(?<!\\w)(?:(?:i|we)(?:'ve| have| already have| do have| don't have| do not have| have got)\\s[^.,;\\n]{0,30}?(?<!\\w)${ASSET}(?!\\w)(?:\\s(?:and|&)\\s(?:\\w+\\s)?${ASSET}(?!\\w))*(?:\\sready)?|${ASSET}\\s(?:is|are)\\s(?:ready|available))`, 'gi'), m => {
    if (!taken({ start: m.index, end: m.index + m[0].length }, ['content'])) add('responsibility', 'content', m.index, m.index + m[0].length, '', { suggested: 'unclear', reason: /n't|not/.test(m[0]) ? 'The client does not have it. Nobody is named to provide it.' : 'The client has it. Sending it is not agreed yet.' })
  })

  each('(?:same|existing|current)\\s(?:content|text(?: and (?:images|photos))?)|(?:use|take|copy|reuse)\\s(?:the\\s|our\\s)?(?:content|text)\\sfrom\\s[^.,;\\n]+', m => { if (!taken({ start: m.index, end: m.index + m[0].length }, ['content'])) add('responsibility', 'content', m.index, m.index + m[0].length) })

  // Definition of done ----------------------------------------------------------------------------
  each(/(?:(?:it|the (?:work|project|site|website|app|job)|this)(?:'s| is| will be)?\s(?:considered\s)?(?:done|complete|finished|accepted)\s(?:when|once|if|after)|(?:definition of done|done means|done when|acceptance criteria|success (?:means|looks like))(?:\s?:|\sis)?|(?:final\s)?(?:sign-?off|approval)\s(?:will\s)?(?:be\s)?(?:given\s|done\s)?(?:by|from|comes from)|(?:i|we|my \w+|our \w+)\s(?:sign off|approve)\s(?:once|when|after)|(?:i|we|my \w+|our \w+)\swill\s(?:sign off|approve|give (?:the )?(?:final )?approval))[^.\n;]*/gi, m =>
    add('constraint', 'done', m.index, m.index + m[0].length))

  // Constraints -----------------------------------------------------------------------------------
  each('(?:in|on|with|using|use|built (?:in|on|with))\\s(?:wordpress|shopify|wix|squarespace|webflow|react(?: native)?|next\\.?js|flutter|django|laravel|php|python|node(?:\\.?js)?|html(?: and css)?|figma|canva|firebase|mysql|tailwind)', m => add('constraint', 'constraints', m.index, m.index + m[0].length))
  each('(?:in\\s)?(?:english|hindi|tamil|telugu|marathi|bengali|kannada|gujarati|punjabi|urdu|malayalam|french|german|spanish|arabic)(?:(?:\\s?,\\s?|\\s(?:and|&|or)\\s)(?:english|hindi|tamil|telugu|marathi|bengali|kannada|gujarati|punjabi|urdu|malayalam|french|german|spanish|arabic))*(?:\\sversions?|\\slanguages?)?', m => add('constraint', 'constraints', m.index, m.index + m[0].length, `Language: ${text.slice(m.index, m.index + m[0].length).replace(/^in\s/i, '')}`))
  const FMT = '(?:ai|png|pdf|svg|jpe?g|psd|eps|mp4|docx?|pptx?|xlsx?|gif)'
  each(`(?:(?:files?|formats?|deliver(?:ed)?|export(?:ed)?)\\s)?(?:in|as)\\s${FMT}(?:(?:\\s?,\\s?|\\s?,?\\s?(?:and|or|&)\\s)${FMT})*(?:\\s(?:files?|formats?))?`, m => add('constraint', 'constraints', m.index, m.index + m[0].length))
  const COLOUR = '(?:dark |light |navy |sky |royal |forest |bright )?(?:red|blue|green|yellow|orange|purple|pink|black|white|gold|golden|silver|brown|beige|cream|maroon|teal|grey|gray)'
  each(`${COLOUR}(?:(?:\\s?,\\s?|\\s(?:and|&)\\s)${COLOUR})*(?:\\s(?:colou?rs?|theme|colou?r scheme))?`, m => add('constraint', 'style', m.index, m.index + m[0].length, `Colours: ${text.slice(m.index, m.index + m[0].length)}`))
  each('(?:our|the|my|existing)\\sbrand (?:colou?rs?|guidelines?|fonts?)', m => add('constraint', 'style', m.index, m.index + m[0].length))
  each('(?:android|ios|iphone|ipad)(?:\\s(?:and|&)\\s(?:android|ios|iphone))?|(?:own|existing|my|our|a)\\s(?:domain|hosting)(?:\\sname)?', m => { if (!taken({ start: m.index, end: m.index + m[0].length })) add('constraint', 'constraints', m.index, m.index + m[0].length) })

  // Features --------------------------------------------------------------------------------------
  // "customers should be able to order ahead"
  each(/(?<!\w)(?:(?:my |our |the )?(?:customers?|users?|people|visitors?|clients?|students?|members?|parents|patients|guests|staff|admins?|buyers|sellers|farmers|restaurants|drivers|teachers|managers|(?:site |shop )?owners?|system|software|platform|portal|chatbot|bot|they|it|site|website|app)\s(?:should|must|shall|can|could|need to|needs to|has to|have to|will)\s(?:also\s)?(?:be able to\s)?(?:(?:allow|let|enable)\s(?:the\s|our\s|my\s)?\w+\s(?:to\s)?)?|(?:i|we)\s(?:should|must|need to|want to|can)\s(?:be able to\s))([^.;!?\n]+)/gi, m => {
    let pos = m.index + m[0].length - m[1].length
    for (const [i, part] of m[1].split(/(\s?,\s?(?:and\s)?|\s(?:and|&)\s)/i).entries()) {
      const at = pos; pos += part.length
      if (i % 2) continue
      const cut = part.search(/\s(?:but|by|before|with|because|so)\s/i)
      const body = (cut > 0 ? part.slice(0, cut) : part).trimEnd()
      if (!body || /^(?:look|feel|be|not|have|load|work|improve|grow|help|cost|know|go|make|sound)\b/i.test(body) && !/^(?:have\s|work (?:offline|without)\b)/i.test(body)) break
      // Later list parts must read like actions ("track delivery"), not a new subject or a leftover word.
      if (i > 0 && (/^(?:i|we|you|it|they|he|she|the|a|an|my|our|your|this|that|please|also|maybe|if|no|not|don't)\b/i.test(body) || body.split(/\s+/).length > 6)) break
      if (i > 0 && body.split(/\s+/).length < 2) { // "questions about fees, courses and hostels" is one action
        const prev = out.at(-1)
        if (prev?.type === 'feature' && prev.end >= m.index && !taken({ start: at, end: at + body.length }) && text.slice(prev.end, at).trim().length <= 5) {
          prev.end = at + body.length; prev.quote = text.slice(prev.start, prev.end); prev.claim = sentenceCase(prev.quote)
        }
        continue
      }
      const s = { start: at, end: at + body.length }
      if (!taken(s)) add('feature', 'features', s.start, s.end)
    }
  })
  const featureHit = (list: [string, string][]) => list.forEach(([re, claim]) => each(re, m => {
    const s = { start: m.index, end: m.index + m[0].length }
    if (taken(s, ['features', 'scope', 'deliverable', 'content', 'budget', 'done'])) return
    const b = before(m.index)
    if (NOHAVE.test(b) || REF.test(b)) return
    if (/^(?:accounts?|search|cart|calendar|schedule|reviews?|billing|maps?|alerts?)$/i.test(m[0]) && /\b(?:my|our|your|busy|bank|instagram|twitter)\s$/i.test(b)) return
    add('feature', 'features', s.start, s.end, claim)
  }))
  featureHit(FEATURES)
  if (hasPrimary) featureHit(SECONDARY)

  // "with a loyalty card, table map and gift vouchers"
  const listed = (m: RegExpMatchArray & { index: number }) => {
    let pos = m.index + m[0].length - m[2].length
    const strict = /^(?:with|have|needs|i\s|we\s)/i.test(m[0])
    if (/^(?:i|we)\s/i.test(m[0]) && !out.some(o => o.field === 'deliverable')) return
    m[2].split(/(\s?,\s?(?:and\s)?|\s(?:and|&|plus)\s)/i).forEach((part, i) => {
      const at = pos; pos += part.length
      if (i % 2) return
      const lead = part.match(/^\s*(?:an?\s|the\s|some\s|our\s)?/i)![0].length
      const body = part.slice(lead).trimEnd()
      const s = { start: at + lead, end: at + lead + body.length }
      if (strict && i > 0 && !out.some(o => o.field === 'features' && o.end <= s.start && o.start >= m.index)) return
      if (!body || body.split(/\s+/).length > 4 || /\d|\b(?:it|to|your|this|that|these|someone|somebody|person|developer|designer|freelancer|quote|results?|demo|one|new|nothing|something|budget|design|team|you|me|us|him|her|them|deadline|theme|look|feel|colou?rs?|experience|idea|time|please|i|we|is|are|will|should|that|which|not|no|like|help|years?|pages?)\b/i.test(body)) return
      if (!taken(s) && !VAGUE.some(v => { v.re.lastIndex = 0; return v.re.test(body) })) add('feature', 'features', s.start, s.end)
    })
  }
  each(/(?<!\w)(?:(?:with|includ(?:e|es|ing)|features?(?:\s?:|\slike|\sare)|it needs|needs|should have|must have|(?<!\b(?:i|we|you|they)\s(?:\w+\s)?)have)\s)((?:an?|the|some|our)\s)?([^.;!?\n]+)/gi, listed)
  each(/(?<!\w)(?:(?:i|we)\s(?:also\s)?(?:want|need)\s)((?:an?|the|some|our)\s)?([^.;!?\n]+)/gi, listed)

  // Who it is for ---------------------------------------------------------------------------------
  each(/(?<!\w)(?:for\s(?:my|our|a|an|the)\s(?!website|site|app|project|same|time|call|meeting|chat|reply|help|quick|update|next|first|moment|content|text|final)[\w'&-]+(?:\s[\w'&-]+){0,3}?(?:\s(?:in|at|near|called|named)\s[A-Z][\w']+(?:\s[A-Z][\w']+)?)?(?=[.,;!?\n]|\s(?:with|and|that|which|by|so|where|we|i|to|before|but|please|asap|it|in|has|who|should|must)(?!\w)|$)|(?:i|we)\s(?:run|own|have|manage|started|operate|sell|make|teach|are|am)\s(?:an?\s|the\s)?[^.,;!?\n]{3,60}?(?=[.,;!?\n]|\s(?:and|but|so)\s|$)|for\s(?:students|parents|customers|tourists|kids|children|seniors|patients|businesses|freelancers|job seekers)[^.,;!?\n]{0,30}|(?:our|the|my)\s(?:target\s)?(?:audience|customers|users)\s(?:is|are)\s[^.,;!?\n]+)/gi, m => {
    if (/^(?:i|we)\s(?:have|am|are)\s(?:to|no|not|a budget|looking|planning|thinking|ready|also|already|got|need|an idea)/i.test(m[0])) return
    if (!taken({ start: m.index, end: m.index + m[0].length }, ['content', 'features', 'deadline', 'budget', 'scope'])) add('context', 'audience', m.index, m.index + m[0].length)
  })

  // Vague words and references --------------------------------------------------------------------
  each(REFERENCE, m => {
    const name = m[1]
    add('constraint', 'style', m.index, m.index + m[0].length, '', { suggested: 'unclear', reason: 'A comparison can be read two ways.', vague: { term: m[0], readings: [`it should look like ${name}`, `it should do what ${name} does`] } })
  })
  VAGUE.forEach(v => each(v.re, m => {
    const s = { start: m.index, end: m.index + m[0].length }
    if (out.some(o => overlaps(o, s) && (o.vague || ['scope', 'deadline', 'features', 'budget', 'done', 'deliverable', 'content'].includes(o.field)))) return
    if (/^(?:pop|different|quality|good|great|best|large|big|small|short|long|support|normal|standard|everything|better|easy|safe)$/i.test(m[0]) && /\b(?:is|sounds?|very|in|to|any|all|of|two|a|for)\s$/i.test(before(m.index)) && /^\s(?:day|luck|morning|evening|if|to hear|ups?|business|company|team|shop|bakery|school|\w+ regards)/i.test(T.slice(s.end))) return
    if (/^(?:big|large|huge|small|short|long|detailed)$/i.test(m[0]) && !/^\s(?:web ?site|site|app|page|logo|project|video|text|poster|menu)/i.test(T.slice(s.end)) && !/\b(?:is|be|keep it|not too|too)\s$/i.test(before(m.index))) return
    if (/^soon$/i.test(m[0]) && /\b(?:talk|speak|see you|meet|hear from you|chat)\s$/i.test(before(m.index))) return
    if (/^(?:good|great|nice|best|perfect|awesome)$/i.test(m[0]) && /^\s?(?:morning|evening|afternoon|day|regards|wishes|to |if )|^\s?[.!]?\s?$/i.test(T.slice(s.end, s.end + 12))) return
    add('constraint', v.field, s.start, s.end, `“${text.slice(s.start, s.end)}”`, { suggested: 'unclear', reason: 'Two builders could read this differently.', vague: { term: text.slice(s.start, s.end), readings: [v.a, v.b], ask: v.ask } })
  }))

  return out.sort((a, b) => a.start - b.start).map(({ start: _s, end: _e, ...c }) => c)
}

import type { Field } from './types'
export interface VagueTerm { re: RegExp; field: Field; a: string; b: string; ask?: string }

const t = (words: string, field: Field, a: string, b: string, ask?: string): VagueTerm =>
  ({ re: new RegExp(`(?<![\\w-])(?:${words})(?![\\w-])`, 'gi'), field, a, b, ask })

/** Two-Builders Test: for each vague term, two honest readings that would lead to different work. */
export const VAGUE: VagueTerm[] = [
  t('a\\.?s\\.?a\\.?p|as soon as possible|as early as possible', 'deadline', 'within a few days, ahead of other work', 'the earliest realistic date after we agree the scope'),
  t('quickly|quick|urgently|urgent|immediately|right away|at the earliest|in a hurry|rush|jaldi|jaldi se', 'deadline', 'finished within a few days', 'finished in a few weeks, without delays'),
  t('whenever (?:you|u) can|no rush|no hurry|(?:no fixed|flexible) (?:deadline|timeline)|take your time', 'deadline', 'any time, with no end date', 'some weeks from now, but still by a date'),
  t('nothing fancy|not too fancy|fancy', 'style', 'a plain look with standard layouts', 'a polished look without special effects'),
  t('soon|shortly|in no time', 'deadline', 'this week', 'some time in the next month or two'),
  t('modern|contemporary|trendy|latest design|up to date', 'style', 'a minimal look with lots of white space', 'a bold look with animation and strong colour'),
  t('simple|basic|straightforward', 'style', 'very few pages and features', 'any number of features, but easy to use'),
  t('clean|minimal|minimalist|minimalistic', 'style', 'few colours and plenty of empty space', 'the current content, better organised'),
  t('professional|corporate|business[- ]like', 'style', 'formal and restrained, like a bank', 'polished and friendly, like a design studio'),
  t('nice|good|great|beautiful|attractive|awesome|cool|amazing|best|pretty|stunning|appealing', 'style', 'a custom design made for you', 'a well chosen ready-made template'),
  t('user[- ]friendly|easy to use|easy|intuitive|convenient', 'style', 'fewer steps for your customers', 'easy for you to update yourself'),
  t('premium|luxury|luxurious|high[- ]end|classy|elegant', 'style', 'dark, sparse and photo-led', 'rich detail, with custom illustration'),
  t('eye[- ]catching|catchy|wow|pop|stand out|unique|creative|different|fun|funky|playful', 'style', 'bright colours and motion', 'an unusual layout with calm colours'),
  t('fast|speedy', 'style', 'pages load fast for visitors', 'the work is delivered fast'),
  t('responsive|mobile[- ]friendly|works everywhere', 'constraints', 'the same content, resized for phones', 'a separate layout designed for phones first'),
  t('interactive|dynamic|animated', 'features', 'visual animation as people scroll', 'content that changes, such as filters or live data'),
  t('secure|safe', 'constraints', 'standard HTTPS and safe forms', 'user accounts, roles and a security review'),
  t('scalable|future[- ]proof|flexible|robust', 'constraints', 'easy to add pages later', 'ready for a large number of users'),
  t('seo|seo[- ]friendly|rank on google|top of google', 'features', 'basic page titles and descriptions', 'ongoing work to improve search ranking'),
  t('affordable|cheap|low[- ]cost|reasonable|budget[- ]friendly|not (?:too )?expensive|economical', 'budget', 'the lowest price, with fewer features', 'a fair market price for the full scope'),
  t('high[- ]quality|quality|top[- ]notch|perfect|proper|properly', 'done', 'no visible errors on common devices', 'approved by you after rounds of changes'),
  t('etc|and so on|and more|and all|or whatever|stuff|things like that|the usual(?: stuff| pages| features)?|usual|standard|normal|all the features|all features|everything', 'features', 'only the items you listed', 'other common features too, not yet listed'),
  t('some changes|a few changes|small changes|minor changes|improve(?:ments)?|better|revamp|refresh|upgrade', 'features', 'a new look with the same content', 'new content and new features too'),
  t('support|maintenance|maintain', 'constraints', 'fixing bugs for a short time after launch', 'regular updates every month'),
  t('big|large|huge|small|short|long|detailed', 'scope', 'about size: how many pages or parts', 'about depth: how much detail in each part'),
  t('colou?rful|bright colou?rs|nice colou?rs|good colou?rs', 'style', 'many colours across the page', 'one or two strong brand colours')
]

/** "like Zomato": copy the look or the behaviour? */
export const REFERENCE = /(?<![\w-])(?:something like|similar to|just like|exactly like|inspired by|same as|like|clone of)\s+([A-Z][\w&'-]*(?:\.[a-z]+)?(?:\s[A-Z][\w&'-]*)?|(?:my|our|the)\s+(?:competitor|friend|old|other)[\w'\s-]{0,25}?(?:site|website|app|page|logo))/g

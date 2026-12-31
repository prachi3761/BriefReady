export type Label = 'confirmed' | 'unclear' | 'missing'
export type ItemType = 'deliverable' | 'feature' | 'constraint' | 'date' | 'responsibility' | 'context'
export type Field =
  | 'deliverable' | 'scope' | 'features' | 'style' | 'deadline' | 'content'
  | 'done' | 'budget' | 'constraints' | 'audience'

/** What an extractor (rules or LLM) may propose. It is only a proposal until the Evidence Lock has run. */
export interface Candidate {
  type: ItemType
  field: Field
  claim: string
  quote: string
  /** Where the extractor thinks the quote starts. Always re-checked by the Evidence Lock. */
  at?: number
  suggested?: 'confirmed' | 'unclear'
  reason?: string
  /** Set when the quote is a vague term: the two ways two builders could read it. */
  vague?: { term: string; readings: [string, string]; ask?: string }
  origin: 'rules' | 'ai' | 'user' | 'answer'
}

export interface Item extends Candidate {
  id: string
  label: 'confirmed' | 'unclear'
  source: string
  start: number
  end: number
  reasons: string[]
  negated: boolean
  confirmedByUser?: boolean
  /** Id of the item that replaced this one, or 'user' when a person removed it. */
  replacedBy?: string
}

export interface Source { id: string; name: string; text: string }

export interface MissingItem {
  id: string; label: 'missing'; field: Field; claim: string; blocking: boolean
}

export interface Question {
  id: string; field: Field; text: string; why: string; weight: number
  blocking: boolean; itemIds: string[]; readings?: [string, string]
}

export interface ReplyChange {
  kind: 'resolved' | 'changed' | 'new' | 'still-unclear'
  title: string; quote: string; before?: string; after: string; itemId: string
}
export interface ReplyReport { sourceId: string; changes: ReplyChange[]; stillOpen: string[] }

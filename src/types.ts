export type Person = 'sush' | 'khush'
export type SectionOwner = Person | 'shared'
export type SectionType = 'fixed' | 'bank' | 'credit_card' | 'extras'

export interface SectionDef {
  id: string
  name: string
  owner: SectionOwner
  type: SectionType
  defaultInTemplate: boolean
}

export interface Category {
  id: string
  name: string
}

/** A fixed expense that repeats every month (rent, EMI, maid) and is seeded into new months. */
export interface RecurringItem {
  id: string
  name: string
  amount: number
  categoryId: string
  sectionId: string
  person: Person
  active: boolean
}

export type UserAccessRole = 'view' | 'edit'

export interface UserAccessEntry {
  email: string
  role: UserAccessRole
}

export interface Settings {
  sections: SectionDef[]
  categories: Category[]
  // Fields below were added after the first release, so they are optional on
  // disk and normalized on load — existing settings.json files stay valid.
  recurring?: RecurringItem[]
  /** Monthly spend limit per category id. */
  budgets?: Record<string, number>
  /** Household savings target for a financial year. */
  savingsGoalPerYear?: number
  /** Soft app-open lock. Not a security boundary — single-user app. */
  appPin?: string
  /**
   * Password required to unlock a finalized month for editing. Stored here, in the data
   * repo, never in the app's code. Absent until the admin sets one.
   */
  monthLockPassword?: string
  /**
   * The admin's email (lower case). Lives in the data repo so it isn't written in the
   * app's public code. Saved automatically by the admin's own phone; restoring a backup
   * never changes it.
   */
  adminEmail?: string
  /**
   * Emails (other than the hardcoded admin) allowed to access this data, and
   * whether they can edit or only view. Enforced client-side only — anyone
   * holding the same GitHub token could bypass this via the API directly.
   */
  userAccess?: UserAccessEntry[]
  /**
   * Expiry date (YYYY-MM-DD) of the GitHub access token, entered by the admin.
   * Shared by every device so everyone's app can warn before it stops working.
   */
  tokenExpiresOn?: string
}

export interface ExpenseItem {
  id: string
  name: string
  amount: number
  categoryId: string
  paid: boolean
  isTransfer: boolean
  carryToNextMonth: boolean
}

export interface SectionInstance {
  sectionId: string
  items: ExpenseItem[]
}

export interface PersonMonth {
  salary: number
  sections: SectionInstance[]
}

export interface Month {
  id: string // YYYY-MM
  people: Record<Person, PersonMonth>
  locked?: boolean
  /** Every item is paid and the month is closed for good. Only counts while `locked` too (see monthStatus). */
  settled?: boolean
}

/** Someone outside the household you either owe money to or are owed by. */
export interface LedgerContact {
  id: string
  name: string
}

export interface LedgerEntry {
  id: string
  contactId: string
  /** 'give' = money you owe them (shown green). 'take' = money they owe you (shown red). */
  type: 'give' | 'take'
  amount: number
  note?: string
  date: string // YYYY-MM-DD
}

export interface Ledger {
  contacts: LedgerContact[]
  entries: LedgerEntry[]
}

export const PEOPLE: Person[] = ['sush', 'khush']

export const PERSON_LABELS: Record<Person, string> = {
  sush: 'Sush',
  khush: 'Khush',
}

export const SECTION_TYPE_LABELS: Record<SectionType, string> = {
  fixed: 'Fixed',
  bank: 'Bank',
  credit_card: 'Credit Card',
  extras: 'Extras',
}

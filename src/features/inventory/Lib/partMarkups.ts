import { roundMoney } from '@/lib/money'

/**
 * The markup catalogue: what parts of a supplier and a category are sold at
 * over cost. An empty supplier or category stands for all of them.
 *
 * The most specific rule wins: supplier and category, then the supplier's own,
 * then the category's own, then the one for everything. `savePartMarkups`
 * orders its SQL the same way; change both together.
 */
export interface PartMarkupRule {
  supplier: string
  category: string
  percent: number
}

/** More pairs than any price list needs. */
export const MAX_MARKUP_RULES = 500

const nameKey = (value: string | null | undefined) => (value ?? '').trim().toLowerCase()

/** What makes a rule unique: its supplier and category, in any case. */
export function markupRuleKey(rule: { supplier: string; category: string }): string {
  return JSON.stringify([nameKey(rule.supplier), nameKey(rule.category)])
}

/** Which rules name a supplier and category another rule names already. */
export function duplicateMarkupRules(
  rules: readonly { supplier: string; category: string }[]
): Set<number> {
  const first = new Map<string, number>()
  const duplicates = new Set<number>()
  rules.forEach((rule, index) => {
    const key = markupRuleKey(rule)
    const earlier = first.get(key)
    if (earlier === undefined) first.set(key, index)
    else duplicates.add(earlier).add(index)
  })
  return duplicates
}

/** The percentage a part is sold at over cost, or null when no rule covers it. */
export function markupPercentForPart(
  rules: readonly PartMarkupRule[],
  part: { supplier?: string | null; category?: string | null }
): number | null {
  const supplier = nameKey(part.supplier)
  const category = nameKey(part.category)
  let best: { rule: PartMarkupRule; score: number } | null = null
  for (const rule of rules) {
    const ruleSupplier = nameKey(rule.supplier)
    const ruleCategory = nameKey(rule.category)
    if (ruleSupplier && ruleSupplier !== supplier) continue
    if (ruleCategory && ruleCategory !== category) continue
    const score = (ruleSupplier ? 2 : 0) + (ruleCategory ? 1 : 0)
    if (!best || score > best.score) best = { rule, score }
  }
  return best ? best.rule.percent : null
}

/** A sell price from cost and a rule's percentage. */
export function priceWithMarkup(cost: number, percent: number): number {
  return roundMoney(cost * (1 + percent / 100))
}

import { describe, expect, it } from 'vitest'
import {
  duplicateMarkupRules,
  markupPercentForPart,
  priceWithMarkup,
} from '@/features/inventory/Lib/partMarkups'
import { partMarkupsSchema } from '@/features/inventory/Schema/partCatalogSchema'

const rule = (supplier: string, category: string, percent: number) => ({
  supplier,
  category,
  percent,
})
const rules = [
  rule('', '', 10),
  rule('', 'Brakes', 20),
  rule('Bosch', '', 30),
  rule('Bosch', 'Brakes', 40),
]

describe('the markup catalogue', () => {
  it.each([
    ['Bosch', 'Brakes', 40],
    ['Bosch', 'Filters', 30],
    ['Denso', 'Brakes', 20],
    ['Denso', 'Filters', 10],
    [null, null, 10],
    [' bosch ', 'BRAKES', 40],
  ])('prices %j / %j at the most specific rule, %d%%', (supplier, category, percent) => {
    expect(markupPercentForPart(rules, { supplier, category })).toBe(percent)
    // Whatever order they are listed in.
    expect(markupPercentForPart([...rules].reverse(), { supplier, category })).toBe(percent)
  })

  it('has no markup for a part no rule covers', () => {
    expect(markupPercentForPart([rule('Bosch', '', 30)], { supplier: 'Denso' })).toBeNull()
  })

  it('adds the percentage on top of the cost', () => {
    expect(priceWithMarkup(10, 30)).toBe(13)
    expect(priceWithMarkup(9.99, 33)).toBe(13.29)
  })

  it('finds a supplier and category named twice, in any case', () => {
    expect([...duplicateMarkupRules([...rules, rule('BOSCH', 'brakes', 5)])].sort()).toEqual([3, 4])
    expect(duplicateMarkupRules(rules).size).toBe(0)
  })

  it('refuses to save a pair twice, or a markup that gives parts away', () => {
    const save = (list: unknown[]) =>
      partMarkupsSchema.safeParse({ rules: list, apply: false, overrideExisting: false }).success
    expect(save(rules)).toBe(true)
    expect(save([rule('', '', 10), rule('', '', 20)])).toBe(false)
    expect(save([rule('', '', -100)])).toBe(false)
  })
})

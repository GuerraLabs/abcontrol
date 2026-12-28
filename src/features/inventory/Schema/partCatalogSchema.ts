import { z } from 'zod'
import { duplicateMarkupRules, MAX_MARKUP_RULES } from '../Lib/partMarkups'

export const CATALOG_NAME_MAX_LENGTH = 200

const catalogName = z.string().trim().min(1, 'Name is required').max(CATALOG_NAME_MAX_LENGTH)
const optionalText = (max: number) => z.string().trim().max(max).default('')

export const supplierSchema = z.object({
  /** Left out for a new one. */
  id: z.string().optional(),
  name: catalogName,
  phone: optionalText(50),
  email: z.union([z.literal(''), z.string().trim().email().max(200)]).default(''),
  notes: optionalText(2000),
})

export const stockLocationSchema = z.object({
  /** Left out for a new one. */
  id: z.string().optional(),
  name: catalogName,
  description: optionalText(500),
})

export const partMarkupsSchema = z.object({
  rules: z
    .array(
      z.object({
        /** Empty for every supplier, or every category. */
        supplier: z.string().trim().max(CATALOG_NAME_MAX_LENGTH),
        category: z.string().trim().max(CATALOG_NAME_MAX_LENGTH),
        // At -100% a part would be given away.
        percent: z.number().gt(-100).max(100_000),
      })
    )
    .max(MAX_MARKUP_RULES)
    .refine((rules) => duplicateMarkupRules(rules).size === 0, {
      message: 'Each supplier and category can only have one markup',
    }),
  /** Also price the parts in stock by the rules, not only keep them. */
  apply: z.boolean(),
  /** Reprice parts that have a sell price already. */
  overrideExisting: z.boolean(),
})

export type SupplierInput = z.input<typeof supplierSchema>
export type StockLocationInput = z.input<typeof stockLocationSchema>
export type PartMarkupsInput = z.input<typeof partMarkupsSchema>

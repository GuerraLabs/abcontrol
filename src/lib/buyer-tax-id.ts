/**
 * The NIT a sale over the counter is made out to when no customer is picked:
 * the buyer's tax number, or "CF" (consumidor final) for a buyer who gives
 * none. A sale has a customer or a NIT, never both.
 */

export const FINAL_CONSUMER = 'CF'

const FINAL_CONSUMER_WORDS = new Set(['CF', 'CONSUMIDORFINAL'])
/** Digits, the last of which may be the check letter K. */
const TAX_NUMBER = /^\d{1,12}[\dK]$/

/**
 * The NIT as it is stored and printed, or null when it is not one. "C/F",
 * "cf" and "consumidor final" are all CF; a number loses its dashes and spaces.
 */
export function normalizeBuyerTaxId(typed: string): string | null {
  const text = typed.toUpperCase().replace(/[\s./-]+/g, '')
  if (FINAL_CONSUMER_WORDS.has(text)) return FINAL_CONSUMER
  return TAX_NUMBER.test(text) ? text : null
}

/** The NIT where a customer's name would stand, on screen and in print. */
export function buyerTaxIdLabel(taxId: string): string {
  return `NIT: ${taxId}`
}

/** Who a document is for: its customer, or the NIT a sale without one was made out to. */
export function buyerName(document: {
  customer?: { name: string } | null
  buyerTaxId?: string | null
}): string | null {
  return (
    document.customer?.name ?? (document.buyerTaxId ? buyerTaxIdLabel(document.buyerTaxId) : null)
  )
}

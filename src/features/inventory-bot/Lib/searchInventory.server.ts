import 'server-only'
import { inventoryListWhere } from '@/features/inventory/Lib/inventoryList.server'
import { db } from '@/lib/db'
import { BOT_SEARCH_LIMIT } from '../constants'
import type { SearchInventoryArgs } from '../Schema/inventoryBotSchema'

/** A part as the bot may speak of it. */
export interface BotPart {
  name: string
  partNumber: string | null
  category: string | null
  /** Null for a fee or consumable the workshop charges but never counts. */
  quantity: number | null
  minQuantity: number
  unit: string | null
  /** Written out in the workshop's currency, or null when none is set. */
  price: string | null
  location: string | null
  tags: string[]
}

export interface BotSearchResult {
  total: number
  parts: BotPart[]
  /** Only the beginnings of the words were found. */
  approximate?: true
}

/**
 * The bot's only way into the inventory: the inventory page's own search, read
 * only and scoped to one workshop. What the part cost and who supplies it are
 * never selected, so the model cannot repeat them into a chat.
 */
export async function searchInventoryForBot(
  organizationId: string,
  args: SearchInventoryArgs,
  formatPrice: (amount: number) => string
): Promise<BotSearchResult> {
  const exact = await search(organizationId, args, formatPrice)
  if (exact.total > 0) return exact
  // "baterias" should find "Batería": the inventory page's search takes the
  // words as typed, which a person corrects on seeing nothing and a bot may not.
  const query = wordStems(args.query)
  if (query === args.query) return exact
  const loose = await search(organizationId, { ...args, query }, formatPrice)
  return loose.total > 0 ? { ...loose, approximate: true } : exact
}

/**
 * Each word without its ending of vowels, n and s, which is where Spanish and
 * English plurals and many accents are. Part numbers and short words stay whole.
 */
export function wordStems(query: string): string {
  return query
    .split(/\s+/)
    .map((word) => {
      if (!/^\p{L}+$/u.test(word)) return word
      const stem = word.replace(/[aeiouáéíóúns]+$/i, '')
      return stem.length >= 3 ? stem : word
    })
    .join(' ')
}

async function search(
  organizationId: string,
  args: SearchInventoryArgs,
  formatPrice: (amount: number) => string
): Promise<BotSearchResult> {
  const where = await inventoryListWhere(organizationId, {
    search: args.query,
    lowStock: args.lowStock,
  })
  const [total, rows] = await Promise.all([
    db.inventoryPart.count({ where }),
    db.inventoryPart.findMany({
      where,
      select: {
        name: true,
        partNumber: true,
        category: true,
        quantity: true,
        minQuantity: true,
        trackStock: true,
        unit: true,
        sellPrice: true,
        location: true,
        tags: true,
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: BOT_SEARCH_LIMIT,
    }),
  ])
  return {
    total,
    parts: rows.map(({ trackStock, quantity, sellPrice, ...part }) => ({
      ...part,
      price: sellPrice > 0 ? formatPrice(sellPrice) : null,
      quantity: trackStock ? quantity : null,
    })),
  }
}

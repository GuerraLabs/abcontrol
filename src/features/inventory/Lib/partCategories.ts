/**
 * The category names the app itself has put on parts in English (the demo
 * data), and the message that names each one. A category is the workshop's own
 * text and is stored as typed; only these are shown in the reader's language.
 */
const KNOWN_CATEGORIES = {
  'body & exterior': 'bodyExterior',
  brakes: 'brakes',
  cooling: 'cooling',
  electrical: 'electrical',
  emissions: 'emissions',
  engine: 'engine',
  exhaust: 'exhaust',
  filters: 'filters',
  'fluids & lubricants': 'fluids',
  'harvest parts': 'harvest',
  hvac: 'hvac',
  hydraulics: 'hydraulics',
  ignition: 'ignition',
  safety: 'safety',
  suspension: 'suspension',
  tires: 'tires',
  transmission: 'transmission',
  undercarriage: 'undercarriage',
} as const

export type KnownCategoryKey = (typeof KNOWN_CATEGORIES)[keyof typeof KNOWN_CATEGORIES]

export function knownCategoryKey(category: string): KnownCategoryKey | null {
  const key = category.trim().toLowerCase()
  return Object.hasOwn(KNOWN_CATEGORIES, key)
    ? KNOWN_CATEGORIES[key as keyof typeof KNOWN_CATEGORIES]
    : null
}

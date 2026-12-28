import { describe, expect, it } from 'vitest'
import { buyerName, normalizeBuyerTaxId } from '@/lib/buyer-tax-id'

describe('the NIT a sale is made out to', () => {
  it.each([
    'CF',
    'cf',
    'C/F',
    'c/f',
    ' C/f ',
    'consumidor final',
    'Consumidor  Final',
  ])('reads %j as the final consumer', (typed) => {
    expect(normalizeBuyerTaxId(typed)).toBe('CF')
  })

  it.each([
    ['1234567-8', '12345678'],
    ['576937k', '576937K'],
    ['576937-K', '576937K'],
    [' 1234 5678 ', '12345678'],
  ])('keeps the number of %j and drops its dashes and spaces', (typed, stored) => {
    expect(normalizeBuyerTaxId(typed)).toBe(stored)
  })

  it.each([
    '',
    '   ',
    'K',
    '7',
    'final',
    'Juan Pérez',
    '12K45',
    '12345678901234',
  ])('refuses %j', (typed) => {
    expect(normalizeBuyerTaxId(typed)).toBeNull()
  })

  it('names the customer when there is one, else the NIT, else nobody', () => {
    expect(buyerName({ customer: { name: 'Ann' }, buyerTaxId: '576937K' })).toBe('Ann')
    expect(buyerName({ customer: null, buyerTaxId: '576937K' })).toBe('NIT: 576937K')
    expect(buyerName({ customer: null, buyerTaxId: null })).toBeNull()
  })
})

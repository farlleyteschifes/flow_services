import { describe, expect, it } from 'vitest'
import { getDefaultServiceType } from '../../app/composables/useService'

describe('tipo de culto inicial', () => {
  it('seleciona madrugada de segunda a sábado antes das 11h em Brasília', () => {
    expect(getDefaultServiceType(new Date('2026-12-19T13:59:00Z'))).toBe('madrugada')
  })

  it('seleciona meio-dia de segunda a sábado entre 11h e 15h em Brasília', () => {
    expect(getDefaultServiceType(new Date('2026-12-19T14:00:00Z'))).toBe('meio-dia')
    expect(getDefaultServiceType(new Date('2026-12-19T17:59:00Z'))).toBe('meio-dia')
  })

  it('seleciona noite de segunda a sábado a partir das 15h em Brasília', () => {
    expect(getDefaultServiceType(new Date('2026-12-19T18:00:00Z'))).toBe('noite')
  })

  it('seleciona EBD no domingo antes das 12h e noite a partir das 12h', () => {
    expect(getDefaultServiceType(new Date('2026-12-20T14:59:00Z'))).toBe('ebd')
    expect(getDefaultServiceType(new Date('2026-12-20T15:00:00Z'))).toBe('noite')
  })
})

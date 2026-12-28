import { describe, expect, it } from 'vitest'
import { buildFrequencyReport, validateReportMonth } from '../../server/utils/reports'

const service = (dateKey: string, adults: number, visitors: number, children = 0, visitingChildren = 0, type: 'ebd' | 'noite' = 'noite') => ({
  dateKey,
  type,
  frequency: { adults, visitors, children, visitingChildren }
})

describe('relatório de frequência', () => {
  it('valida o mês e calcula médias e percentual de visitantes', () => {
    const month = validateReportMonth('2026-02')
    const report = buildFrequencyReport([
      service('2026-02-01', 10, 2, 1, 0, 'ebd'),
      service('2026-02-03', 6, 4, 0, 2)
    ] as never[], month, { adults: 130, children: 20 })

    expect(report.period).toEqual({ start: '2026-02-01', end: '2026-02-28' })
    expect(report.averages.total).toBe(12.5)
    expect(report.averages.adults).toBe(8)
    expect(report.visitorPercentage).toBe(32)
    expect(report.byWeekday[0]).toMatchObject({ label: 'Domingo — EBD', services: 1, average: 13 })
    expect(report.byWeekday[0].adultParticipation).toBe(7.69)
    expect(report.byWeekday[0].memberAverage).toBe(11)
    expect(report.byWeekday[0].memberParticipation).toBe(7.33)
    expect(report.byWeekday[3]).toMatchObject({ label: 'Terça-feira', services: 1, average: 12 })
    expect(report.byWeek[0]).toMatchObject({ label: '1ª semana', adults: 10, visitors: 2, visitorPercentage: 15.38 })
    expect(report.byWeek[1]).toMatchObject({ label: '2ª semana', adults: 6, visitors: 4, visitingChildren: 2 })
  })

  it('retorna zeros quando não existem cultos no mês', () => {
    const report = buildFrequencyReport([] as never[], validateReportMonth('2026-02'))
    expect(report.serviceCount).toBe(0)
    expect(report.averages.total).toBe(0)
    expect(report.visitorPercentage).toBe(0)
    expect(report.byWeek.every((week) => week.average === 0)).toBe(true)
  })
})

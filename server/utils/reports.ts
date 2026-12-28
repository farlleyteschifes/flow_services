import { badRequest } from './api-error'
import type { Frequency, ServiceDocument } from '../database/models'

export type ReportMonth = {
  year: number
  month: number
  value: string
  start: string
  end: string
}

export function validateReportMonth(value: unknown): ReportMonth {
  if (typeof value !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
    throw badRequest('Informe o mês do relatório no formato AAAA-MM.', {
      month: ['O mês deve estar no formato AAAA-MM.']
    })
  }

  const [year, month] = value.split('-').map(Number)
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()

  return {
    year,
    month,
    value,
    start: `${value}-01`,
    end: `${value}-${String(lastDay).padStart(2, '0')}`
  }
}

export function validateReportMemberCount(value: unknown, label: string) {
  const count = typeof value === 'number' ? value : Number(value)
  if (!Number.isInteger(count) || count < 0 || count > 1000000) {
    throw badRequest(`A quantidade de membros ${label} deve ser um número inteiro não negativo.`, {
      [label]: ['Informe um número inteiro igual ou maior que zero.']
    })
  }
  return count
}

function total(frequency: Frequency) {
  return frequency.adults + frequency.visitors + frequency.children + frequency.visitingChildren
}

function mondayOfWeek(dateKey: string) {
  const date = new Date(`${dateKey}T00:00:00Z`)
  const day = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() - day + 1)
  return date.toISOString().slice(0, 10)
}

export function buildFrequencyReport(services: ServiceDocument[], month: ReportMonth, memberCounts = { adults: 0, children: 0 }) {
  const weekdays = [
    'Domingo — EBD', 'Domingo — Culto à noite', 'Segunda-feira', 'Terça-feira',
    'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'
  ]
  const categories = ['adults', 'children', 'visitors', 'visitingChildren'] as const
  const sums = { adults: 0, children: 0, visitors: 0, visitingChildren: 0, total: 0 }
  const weekdayBuckets = weekdays.map((label) => ({ label, total: 0, services: 0, adults: 0, children: 0, visitors: 0, visitingChildren: 0 }))
  const weekBuckets = new Map<string, { start: string; total: number; services: number; adults: number; children: number; visitors: number; visitingChildren: number }>()

  for (const service of services) {
    const frequency = service.frequency
    const serviceTotal = total(frequency)
    for (const category of categories) sums[category] += frequency[category]
    sums.total += serviceTotal

    const date = new Date(`${service.dateKey}T00:00:00Z`)
    const weekday = date.getUTCDay()
    const bucketIndex = weekday === 0 ? (service.type === 'ebd' ? 0 : 1) : weekday + 1
    weekdayBuckets[bucketIndex].total += serviceTotal
    weekdayBuckets[bucketIndex].services += 1
    weekdayBuckets[bucketIndex].adults += frequency.adults
    weekdayBuckets[bucketIndex].children += frequency.children
    weekdayBuckets[bucketIndex].visitors += frequency.visitors
    weekdayBuckets[bucketIndex].visitingChildren += frequency.visitingChildren

    const weekStart = mondayOfWeek(service.dateKey)
    const bucket = weekBuckets.get(weekStart) ?? { start: weekStart, total: 0, services: 0, adults: 0, children: 0, visitors: 0, visitingChildren: 0 }
    bucket.total += serviceTotal
    bucket.services += 1
    bucket.adults += frequency.adults
    bucket.children += frequency.children
    bucket.visitors += frequency.visitors
    bucket.visitingChildren += frequency.visitingChildren
    weekBuckets.set(weekStart, bucket)
  }

  const count = services.length
  const average = (value: number) => count ? Number((value / count).toFixed(2)) : 0
  const visitorTotal = sums.visitors + sums.visitingChildren
  const memberTotal = sums.adults + sums.children

  return {
    month: month.value,
    serviceCount: count,
    averages: {
      total: average(sums.total),
      adults: average(sums.adults),
      children: average(sums.children),
      visitors: average(sums.visitors),
      visitingChildren: average(sums.visitingChildren)
    },
    totals: { total: sums.total, members: memberTotal, visitors: visitorTotal },
    visitorPercentage: sums.total ? Number(((visitorTotal / sums.total) * 100).toFixed(2)) : 0,
    byWeekday: weekdayBuckets.map((bucket) => ({
      label: bucket.label,
      total: bucket.total,
      services: bucket.services,
      average: bucket.services ? Number((bucket.total / bucket.services).toFixed(2)) : 0,
      adults: bucket.services ? Number((bucket.adults / bucket.services).toFixed(2)) : 0,
      children: bucket.services ? Number((bucket.children / bucket.services).toFixed(2)) : 0,
      visitors: bucket.services ? Number((bucket.visitors / bucket.services).toFixed(2)) : 0,
      visitingChildren: bucket.services ? Number((bucket.visitingChildren / bucket.services).toFixed(2)) : 0,
      visitorPercentage: bucket.total ? Number((((bucket.visitors + bucket.visitingChildren) / bucket.total) * 100).toFixed(2)) : 0,
      adultParticipation: memberCounts.adults ? Number(((bucket.adults / bucket.services / memberCounts.adults) * 100).toFixed(2)) : 0,
      childParticipation: memberCounts.children ? Number(((bucket.children / bucket.services / memberCounts.children) * 100).toFixed(2)) : 0,
      memberAverage: bucket.services ? Number(((bucket.adults + bucket.children) / bucket.services).toFixed(2)) : 0,
      memberParticipation: memberCounts.adults + memberCounts.children ? Number((((bucket.adults + bucket.children) / bucket.services / (memberCounts.adults + memberCounts.children)) * 100).toFixed(2)) : 0
    })),
    byWeek: [...weekBuckets.values()].sort((a, b) => a.start.localeCompare(b.start)).map((bucket, index) => ({
      label: `${index + 1}ª semana`,
      services: bucket.services,
      total: bucket.total,
      average: bucket.services ? Number((bucket.total / bucket.services).toFixed(2)) : 0,
      adults: bucket.services ? Number((bucket.adults / bucket.services).toFixed(2)) : 0,
      children: bucket.services ? Number((bucket.children / bucket.services).toFixed(2)) : 0,
      visitors: bucket.services ? Number((bucket.visitors / bucket.services).toFixed(2)) : 0,
      visitingChildren: bucket.services ? Number((bucket.visitingChildren / bucket.services).toFixed(2)) : 0,
      visitorPercentage: bucket.total ? Number((((bucket.visitors + bucket.visitingChildren) / bucket.total) * 100).toFixed(2)) : 0,
      adultParticipation: memberCounts.adults ? Number(((bucket.adults / bucket.services / memberCounts.adults) * 100).toFixed(2)) : 0,
      childParticipation: memberCounts.children ? Number(((bucket.children / bucket.services / memberCounts.children) * 100).toFixed(2)) : 0,
      memberAverage: bucket.services ? Number(((bucket.adults + bucket.children) / bucket.services).toFixed(2)) : 0,
      memberParticipation: memberCounts.adults + memberCounts.children ? Number((((bucket.adults + bucket.children) / bucket.services / (memberCounts.adults + memberCounts.children)) * 100).toFixed(2)) : 0
    })),
    period: { start: month.start, end: month.end }
  }
}

export type FrequencyReport = {
  month: string
  serviceCount: number
  averages: { total: number; adults: number; children: number; visitors: number; visitingChildren: number }
  totals: { total: number; members: number; visitors: number }
  visitorPercentage: number
  byWeekday: { label: string; total: number; services: number; average: number; adults: number; children: number; visitors: number; visitingChildren: number; visitorPercentage: number; adultParticipation: number; childParticipation: number; memberAverage: number; memberParticipation: number }[]
  byWeek: { label: string; total: number; services: number; average: number; adults: number; children: number; visitors: number; visitingChildren: number; visitorPercentage: number; adultParticipation: number; childParticipation: number; memberAverage: number; memberParticipation: number }[]
  period: { start: string; end: string }
}

type ApiEnvelope<T> = { data: T }

export function useReport() {
  const { csrfToken } = useAuth()
  const mutationHeaders = () => csrfToken.value ? { 'x-csrf-token': csrfToken.value } : undefined
  const getFrequencyReport = (month: string) => $fetch<ApiEnvelope<{ report: FrequencyReport }>>(
    '/api/reports/frequency', { query: { month } }
  )
  const updateMemberCounts = (adults: number, children: number) => $fetch<ApiEnvelope<{ memberCounts: { adults: number; children: number } }>>(
    '/api/churches/membership', { method: 'PATCH', body: { adults, children }, headers: mutationHeaders() }
  )

  return { getFrequencyReport, updateMemberCounts }
}

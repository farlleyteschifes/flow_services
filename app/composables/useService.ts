export const serviceTypes = [
  { value: 'madrugada', label: 'Madrugada' },
  { value: 'meio-dia', label: 'Culto ao meio-dia' },
  { value: 'noite', label: 'Culto à Noite' },
  { value: 'ebd', label: 'EBD' }
] as const

export const frequencyItems = [
  { key: 'adults', label: 'Membros Adultos' },
  { key: 'visitors', label: 'Adultos Visitantes' },
  { key: 'children', label: 'Membros Crianças' },
  { key: 'visitingChildren', label: 'Crianças Visitantes' }
] as const

export const participantRoles = [
  { key: 'worship', label: 'Louvor' },
  { key: 'word', label: 'Palavra' },
  { key: 'gate', label: 'Portão' }
] as const

export const worshipGroups = [
  { value: 'louvor', label: 'Grupo de Louvor' },
  { value: 'senhoras', label: 'Senhoras' },
  { value: 'jovens', label: 'Jovens' }
] as const

export type ServiceType = typeof serviceTypes[number]['value']
export type FrequencyKey = typeof frequencyItems[number]['key']
export type ParticipantRole = typeof participantRoles[number]['key']
export type WorshipGroup = typeof worshipGroups[number]['value']

export type Song = {
  id: string
  kind?: 'song'
  number: number | null
  isLoose: boolean
  name: string
  collectionName?: string
  source?: 'catalog' | 'coletanea'
  group?: WorshipGroup
} | {
  id: string
  kind: 'group'
  group: WorshipGroup
}
export type Participant = { id: string; name: string }
export type Visitor = { id: string; name: string; phone?: string; observation?: string; watchedYoutube?: boolean }
export type ServicePhoto = { id: string; url: string; contentType: string; size: number; createdAt: string }
export type Service = {
  id: string
  date: string
  type: ServiceType
  observation: string
  frequency: Record<FrequencyKey, number>
  songs: Song[]
  visitors: Visitor[]
  participants: Record<ParticipantRole, Participant[]>
  photos: ServicePhoto[]
}
export type Member = { id: string; name: string; active: boolean }

const BRAZIL_TIME_ZONE = 'America/Sao_Paulo'

type BrazilDateTime = {
  date: string
  hour: number
  minute: number
}

export function getBrazilDateTime(now = new Date()): BrazilDateTime {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: BRAZIL_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(now)
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))

  return {
    date: `${values.year}-${values.month}-${values.day}`,
    hour: Number(values.hour),
    minute: Number(values.minute)
  }
}

export function getDefaultServiceType(now = new Date()): ServiceType {
  const { date, hour } = getBrazilDateTime(now)
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()

  if (weekday === 0) return hour < 12 ? 'ebd' : 'noite'
  if (hour < 11) return 'madrugada'
  if (hour < 15) return 'meio-dia'
  return 'noite'
}

export function serviceTypeLabel(type: ServiceType) {
  return serviceTypes.find((item) => item.value === type)?.label ?? type
}

export function formatServiceDate(date: string) {
  const [year, month, day] = date.split('-')
  return `${day}/${month}/${year}`
}

export function formatVisitorPhone(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 11)
  if (digits.length <= 2) return digits ? `(${digits}` : ''
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
}

export function buildVisitorShareText(service: Service, churchName: string) {
  const lines = [
    `*${churchName} — Visitantes do culto*`,
    `*Data:* ${formatServiceDate(service.date)}`,
    `*Tipo:* ${serviceTypeLabel(service.type)}`,
    '',
    ...(service.visitors.length
      ? service.visitors.flatMap((visitor, index) => [
          `${index + 1}. *${visitor.name}*${visitor.phone ? ` — ${visitor.phone}` : ''}${visitor.watchedYoutube ? ' — Assistiu pelo YouTube' : ''}`,
          ...(visitor.observation ? [`   Observação: ${visitor.observation}`] : [])
        ])
      : ['Nenhum visitante registrado'])
  ]

  return lines.join('\n')
}

export function buildServiceShareText(service: Service, churchName: string, photoGalleryLink?: string) {
  const totalPresent = Object.values(service.frequency).reduce((total, value) => total + value, 0)
  const lines = [
    `*${churchName} — Registro de culto*`,
    `*Data:* ${formatServiceDate(service.date)}`,
    `*Tipo:* ${serviceTypeLabel(service.type)}`,
    '',
    '*Frequência*',
    ...frequencyItems.map((item) => `• ${item.label}: ${service.frequency[item.key]}`),
    `*Total de presentes: ${totalPresent}*`,
    '',
    '*Louvores*',
    ...(service.songs.length
      ? service.songs.map((song) => song.kind === 'group'
        ? `• ${worshipGroups.find((group) => group.value === song.group)?.label ?? song.group}`
        : `• ${song.isLoose ? 'Avulso' : song.number} — ${song.name}${song.collectionName ? ` (${song.collectionName})` : ''}`)
      : ['• Nenhum louvor registrado']),
    '',
    '*Responsáveis*',
    ...participantRoles.map((role) => {
      const names = service.participants[role.key].map((member) => member.name)
      return `${role.label}: ${names.length ? names.join(', ') : 'Nenhum responsável'}`
    }),
    ...((service.photos?.length ?? 0) && photoGalleryLink
      ? ['', `Há o registro de ${service.photos.length} fotos`, photoGalleryLink]
      : [])
  ]

  return lines.join('\n')
}

export function buildSongListShareText(service: Service, churchName: string) {
  const lines = [
    `*${churchName} — Registro de culto*`,
    `*Data:* ${formatServiceDate(service.date)}`,
    `*Tipo:* ${serviceTypeLabel(service.type)}`,
    '',
    'Lista de Louvores',
    ...(service.songs.length
      ? service.songs.map((song) => song.kind === 'group'
        ? `*${worshipGroups.find((group) => group.value === song.group)?.label ?? song.group}*`
        : `${song.isLoose ? 'Avulso' : song.number}:${song.name}${song.collectionName ? ` (${song.collectionName})` : ''}`)
      : ['Nenhum louvor registrado'])
  ]

  return lines.join('\n')
}

type ApiEnvelope<T> = { data: T }

export function useService() {
  const { csrfToken } = useAuth()
  const mutationHeaders = () => csrfToken.value ? { 'x-csrf-token': csrfToken.value } : undefined

  const getService = (date: string, type: ServiceType) => $fetch<ApiEnvelope<{ service: Service | null }>>(
    '/api/services', { query: { date, type } }
  )
  const createService = (date: string, type: ServiceType) => $fetch<ApiEnvelope<{ service: Service }>>(
    '/api/services', { method: 'POST', body: { date, type }, headers: mutationHeaders() }
  )
  const changeFrequency = (serviceId: string, category: FrequencyKey, delta: number) => $fetch<ApiEnvelope<{ service: Service, changed: boolean }>>(
    `/api/services/${serviceId}/frequency`, { method: 'PATCH', body: { category, delta }, headers: mutationHeaders() }
  )
  const setFrequency = (serviceId: string, category: FrequencyKey, value: number) => $fetch<ApiEnvelope<{ service: Service, changed: boolean }>>(
    `/api/services/${serviceId}/frequency`, { method: 'PUT', body: { category, value }, headers: mutationHeaders() }
  )
  const updateObservation = (serviceId: string, observation: string) => $fetch<ApiEnvelope<{ service: Service }>>(
    `/api/services/${serviceId}/observation`, { method: 'PATCH', body: { observation }, headers: mutationHeaders() }
  )
  const addVisitor = (serviceId: string, name: string, phone: string, observation: string, watchedYoutube: boolean) => $fetch<ApiEnvelope<{ service: Service, visitor: Visitor }>>(
    `/api/services/${serviceId}/visitors`, { method: 'POST', body: { name, phone, observation, watchedYoutube }, headers: mutationHeaders() }
  )
  const removeVisitor = (serviceId: string, visitorId: string) => $fetch<ApiEnvelope<{ service: Service, removed: boolean }>>(
    `/api/services/${serviceId}/visitors/${visitorId}`, { method: 'DELETE', headers: mutationHeaders() }
  )
  const addSong = (serviceId: string, songId: string, collectionName?: string, group?: WorshipGroup) => $fetch<ApiEnvelope<{ service: Service, added: boolean }>>(
    `/api/services/${serviceId}/songs`, { method: 'POST', body: { songId, collectionName, group }, headers: mutationHeaders() }
  )
  const addGroup = (serviceId: string, group: WorshipGroup) => $fetch<ApiEnvelope<{ service: Service, added: boolean }>>(
    `/api/services/${serviceId}/songs`, { method: 'POST', body: { group }, headers: mutationHeaders() }
  )
  const removeSong = (serviceId: string, songId: string) => $fetch<ApiEnvelope<{ service: Service, removed: boolean }>>(
    `/api/services/${serviceId}/songs/${songId}`, { method: 'DELETE', headers: mutationHeaders() }
  )
  const addParticipant = (serviceId: string, role: ParticipantRole, memberId: string) => $fetch<ApiEnvelope<{ service: Service, added: boolean }>>(
    `/api/services/${serviceId}/participants`, { method: 'POST', body: { role, memberId }, headers: mutationHeaders() }
  )
  const removeParticipant = (serviceId: string, role: ParticipantRole, memberId: string) => $fetch<ApiEnvelope<{ service: Service, removed: boolean }>>(
    `/api/services/${serviceId}/participants/${role}/${memberId}`, { method: 'DELETE', headers: mutationHeaders() }
  )
  const deleteService = (serviceId: string) => $fetch<ApiEnvelope<{ serviceId: string, deleted: boolean }>>(
    `/api/services/${serviceId}`, { method: 'DELETE', headers: mutationHeaders() }
  )
  const searchSongs = (search: string) => $fetch<ApiEnvelope<{ songs: Song[] }>>('/api/songs', { query: { search, limit: 10 } })
  const searchCollectionSongs = (search: string) => $fetch<ApiEnvelope<{ songs: Song[] }>>('/api/coletaneas', { query: { search, limit: 10 } })
  const createSong = (number: number | null, name: string, isLoose = false, collectionName?: string) => $fetch<ApiEnvelope<{ song: Song }>>('/api/songs', {
    method: 'POST', body: { number, name, isLoose, collectionName }, headers: mutationHeaders()
  })
  const searchMembers = (search: string) => $fetch<ApiEnvelope<{ members: Member[] }>>('/api/members', { query: { search, limit: 10 } })
  const createMember = (name: string) => $fetch<ApiEnvelope<{ member: Member }>>('/api/members', {
    method: 'POST', body: { name }, headers: mutationHeaders()
  })
  const registerPhoto = (serviceId: string, photo: { pathname: string; url: string; contentType: string; size: number }) => $fetch<ApiEnvelope<{ photo: ServicePhoto }>>(
    `/api/services/${serviceId}/photos`, { method: 'POST', body: photo, headers: mutationHeaders() }
  )
  const deletePhoto = (serviceId: string, photoId: string) => $fetch<ApiEnvelope<{ deleted: boolean }>>(
    `/api/services/${serviceId}/photos/${photoId}`, { method: 'DELETE', headers: mutationHeaders() }
  )

  return {
    getService, createService, changeFrequency, setFrequency, updateObservation, addVisitor, removeVisitor, addSong, removeSong,
    addParticipant, removeParticipant, deleteService, searchSongs, searchCollectionSongs, addGroup,
    createSong, searchMembers, createMember, registerPhoto, deletePhoto
  }
}

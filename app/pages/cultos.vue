<script setup lang="ts">
import {
  frequencyItems,
  participantRoles,
  serviceTypes,
  worshipGroups,
  type FrequencyKey,
  type Member,
  type ParticipantRole,
  type Service,
  type ServiceType,
  type Song,
  type Visitor,
  type WorshipGroup,
  buildServiceShareText,
  buildVisitorShareText,
  buildSongListShareText,
  formatServiceDate,
  formatVisitorPhone,
  serviceTypeLabel,
  getBrazilDateTime,
  getDefaultServiceType
} from '~/composables/useService'
import { upload } from '@vercel/blob/client'

definePageMeta({ middleware: 'auth' })

const { church, logout } = useAuth()
const {
  getService, createService, changeFrequency, setFrequency, addSong, removeSong,
  updateObservation,
  addVisitor, removeVisitor,
  addParticipant, removeParticipant, deleteService, searchSongs, searchCollectionSongs, addGroup,
  createSong, searchMembers, createMember, registerPhoto, deletePhoto
} = useService()
const { messageFor } = useApiError()

const initialNow = new Date()
const initialBrazilDateTime = getBrazilDateTime(initialNow)
const route = useRoute()
const queryDate = typeof route.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(route.query.date) ? route.query.date : undefined
const queryType = typeof route.query.type === 'string' && serviceTypes.some((item) => item.value === route.query.type)
  ? route.query.type as ServiceType
  : undefined
const selectedDate = ref(queryDate ?? initialBrazilDateTime.date)
const selectedType = ref<ServiceType>(queryType ?? getDefaultServiceType(initialNow))
const service = ref<Service | null>(null)
const loading = ref(false)
const actionPending = ref(false)
const errorMessage = ref('')
const savedMessage = ref('')
const frequencyMonitorOpen = ref(false)
const frequencyMonitorPending = ref(false)
let frequencyMonitorInterval: ReturnType<typeof setInterval> | undefined

const songSearch = ref('')
const songOptions = ref<Song[]>([])
const songPending = ref(false)
const selectedSongGroup = ref<WorshipGroup>('louvor')

const memberDrafts = reactive<Record<ParticipantRole, string>>({ worship: '', word: '', gate: '' })
const memberOptions = reactive<Record<ParticipantRole, Member[]>>({ worship: [], word: [], gate: [] })
const selectedMemberIds = reactive<Record<ParticipantRole, string | null>>({ worship: null, word: null, gate: null })
const memberPending = reactive<Record<ParticipantRole, boolean>>({ worship: false, word: false, gate: false })
const frequencyDrafts = reactive<Record<FrequencyKey, number>>({ adults: 0, visitors: 0, children: 0, visitingChildren: 0 })
const frequencyOptions = [1, 2, 3, -1, -2, -3] as const
const observationPending = ref(false)
const visitorModalOpen = ref(false)
const visitorPending = ref(false)
const visitorDraft = reactive({ name: '', phone: '', observation: '', watchedYoutube: false })
const cameraInput = ref<HTMLInputElement | null>(null)
const galleryInput = ref<HTMLInputElement | null>(null)
const photoPending = ref(false)
const photoDeleting = ref<string | null>(null)

const showSaved = (message = 'Alteração salva.') => {
  savedMessage.value = message
  window.setTimeout(() => { savedMessage.value = '' }, 2500)
}
const handleError = (error: unknown) => { errorMessage.value = messageFor(error) }
const syncFrequencyDrafts = (currentService: Service) => {
  for (const item of frequencyItems) frequencyDrafts[item.key] = currentService.frequency[item.key]
}

const frequencyMonitorTotals = computed(() => {
  const frequency = service.value?.frequency
  const adultVisitors = frequency?.visitors ?? 0
  const visitingChildren = frequency?.visitingChildren ?? 0
  const adultMembers = frequency?.adults ?? 0
  const memberChildren = frequency?.children ?? 0

  return {
    visitors: adultVisitors + visitingChildren,
    members: adultMembers + memberChildren,
    general: adultVisitors + visitingChildren + adultMembers + memberChildren
  }
})

const frequencyMonitorPercentages = computed(() => {
  const { members, visitors, general } = frequencyMonitorTotals.value
  if (!general) return { members: 0, visitors: 0 }

  return {
    members: Math.round((members / general) * 100),
    visitors: Math.round((visitors / general) * 100)
  }
})

const refreshFrequencyMonitor = async () => {
  if (!frequencyMonitorOpen.value || frequencyMonitorPending.value) return
  frequencyMonitorPending.value = true
  try {
    const response = await getService(selectedDate.value, selectedType.value)
    if (response.data.service) {
      service.value = response.data.service
      syncFrequencyDrafts(response.data.service)
    }
  } catch (error) {
    handleError(error)
  } finally {
    frequencyMonitorPending.value = false
  }
}

const closeFrequencyMonitor = () => {
  frequencyMonitorOpen.value = false
  if (frequencyMonitorInterval) {
    clearInterval(frequencyMonitorInterval)
    frequencyMonitorInterval = undefined
  }
}

const openFrequencyMonitor = async () => {
  frequencyMonitorOpen.value = true
  await refreshFrequencyMonitor()
  frequencyMonitorInterval = setInterval(() => { void refreshFrequencyMonitor() }, 5000)
}

const loadService = async (createIfMissing = true) => {
  if (!selectedDate.value) return
  loading.value = true
  errorMessage.value = ''
  service.value = null
  try {
    const response = await getService(selectedDate.value, selectedType.value)
    if (response.data.service) {
      service.value = response.data.service
      syncFrequencyDrafts(response.data.service)
    } else if (createIfMissing) {
      const created = await createService(selectedDate.value, selectedType.value)
      service.value = created.data.service
      syncFrequencyDrafts(created.data.service)
      showSaved('Culto iniciado.')
    }
  } catch (error) {
    handleError(error)
  } finally {
    loading.value = false
  }
}

const refreshService = async () => {
  await loadService(false)
  showSaved('Dados atualizados.')
}

const closeService = () => {
  if (loading.value) return
  service.value = null
  visitorModalOpen.value = false
  closeFrequencyMonitor()
  errorMessage.value = ''
  savedMessage.value = ''
}

const updateFrequency = async (category: FrequencyKey, delta: number) => {
  if (!service.value || actionPending.value) return
  actionPending.value = true
  errorMessage.value = ''
  try {
    const response = await changeFrequency(service.value.id, category, delta)
    service.value = response.data.service
    syncFrequencyDrafts(response.data.service)
  } catch (error) { handleError(error) } finally { actionPending.value = false }
}

const setFrequencyValue = async (category: FrequencyKey) => {
  if (!service.value || actionPending.value) return
  const value = Number(frequencyDrafts[category])

  if (!Number.isInteger(value) || value < 0) {
    frequencyDrafts[category] = service.value.frequency[category]
    errorMessage.value = 'Informe um número inteiro igual ou maior que zero.'
    return
  }

  if (value === service.value.frequency[category]) return
  actionPending.value = true
  errorMessage.value = ''
  try {
    const response = await setFrequency(service.value.id, category, value)
    service.value = response.data.service
    syncFrequencyDrafts(response.data.service)
  } catch (error) {
    frequencyDrafts[category] = service.value.frequency[category]
    handleError(error)
  } finally {
    actionPending.value = false
  }
}

const saveObservation = async () => {
  if (!service.value || observationPending.value) return
  const observation = service.value.observation.trim()

  observationPending.value = true
  errorMessage.value = ''
  try {
    const response = await updateObservation(service.value.id, observation)
    service.value = response.data.service
    showSaved()
  } catch (error) {
    handleError(error)
  } finally {
    observationPending.value = false
  }
}

let songSearchSequence = 0
const findSongs = async () => {
  const search = songSearch.value.trim()
  if (!search) { songOptions.value = []; return }
  const sequence = ++songSearchSequence
  try {
    const [catalogResponse, collectionResponse] = await Promise.all([
      searchSongs(search),
      searchCollectionSongs(search)
    ])
    if (sequence === songSearchSequence) {
      const results = [...collectionResponse.data.songs, ...catalogResponse.data.songs]
      const seen = new Set<string>()
      songOptions.value = results.filter((song) => {
        const key = `${song.number ?? 'avulso'}:${song.name.toLocaleLowerCase('pt-BR')}`
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
    }
  } catch (error) { handleError(error) }
}

const addSongToService = async (song: Song) => {
  if (!service.value || songPending.value || song.kind === 'group') return
  songPending.value = true
  try {
    const songId = song.source === 'coletanea'
      ? (await createSong(song.number, song.name, false, song.collectionName)).data.song.id
      : song.id
    const response = await addSong(service.value.id, songId, song.source === 'coletanea' ? song.collectionName : undefined, selectedSongGroup.value)
    service.value = response.data.service
    songSearch.value = ''
    songOptions.value = []
    showSaved(response.data.added ? 'Louvor adicionado.' : 'Louvor já estava no culto.')
  } catch (error) { handleError(error) } finally { songPending.value = false }
}

const addGroupToService = async () => {
  if (!service.value || songPending.value) return
  songPending.value = true
  try {
    const response = await addGroup(service.value.id, selectedSongGroup.value)
    service.value = response.data.service
    showSaved('Grupo adicionado à lista.')
  } catch (error) { handleError(error) } finally { songPending.value = false }
}

const removeSongFromService = async (song: Song) => {
  if (!service.value || songPending.value) return
  songPending.value = true
  try {
    const response = await removeSong(service.value.id, song.id)
    service.value = response.data.service
    showSaved('Louvor removido.')
  } catch (error) { handleError(error) } finally { songPending.value = false }
}

const findMembers = async (role: ParticipantRole) => {
  const search = memberDrafts[role].trim()
  selectedMemberIds[role] = null
  if (!search) { memberOptions[role] = []; return }
  try {
    const response = await searchMembers(search)
    memberOptions[role] = response.data.members
  } catch (error) { handleError(error) }
}

const selectMember = (role: ParticipantRole, member: Member) => {
  memberDrafts[role] = member.name
  selectedMemberIds[role] = member.id
  memberOptions[role] = []
}

const addMemberToRole = async (role: ParticipantRole) => {
  if (!service.value || !memberDrafts[role].trim() || memberPending[role]) return
  memberPending[role] = true
  try {
    let memberId = selectedMemberIds[role]
    if (!memberId) memberId = (await createMember(memberDrafts[role])).data.member.id
    const response = await addParticipant(service.value.id, role, memberId)
    service.value = response.data.service
    memberDrafts[role] = ''
    selectedMemberIds[role] = null
    memberOptions[role] = []
    showSaved(response.data.added ? 'Participante adicionado.' : 'Participante já estava nesta função.')
  } catch (error) { handleError(error) } finally { memberPending[role] = false }
}

const removeMemberFromRole = async (role: ParticipantRole, member: { id: string }) => {
  if (!service.value || memberPending[role]) return
  memberPending[role] = true
  try {
    const response = await removeParticipant(service.value.id, role, member.id)
    service.value = response.data.service
    showSaved('Participante removido.')
  } catch (error) { handleError(error) } finally { memberPending[role] = false }
}

const removeCurrentService = async () => {
  if (!service.value || !window.confirm('Deseja Excluir as informações do Culto?')) return
  actionPending.value = true
  try {
    await deleteService(service.value.id)
    service.value = null
    showSaved('Culto excluído.')
  } catch (error) { handleError(error) } finally { actionPending.value = false }
}

const shareServiceOnWhatsApp = () => {
  if (!service.value) return

  const galleryLink = service.value.photos.length
    ? new URL(`/fotos/${service.value.id}`, window.location.origin).toString()
    : undefined
  const message = encodeURIComponent(buildServiceShareText(service.value, church.value?.name ?? 'Igreja', galleryLink))
  window.open(`https://wa.me/?text=${message}`, '_blank', 'noopener,noreferrer')
}

const shareSongListOnWhatsApp = () => {
  if (!service.value) return

  const message = encodeURIComponent(buildSongListShareText(service.value, church.value?.name ?? 'Igreja'))
  window.open(`https://wa.me/?text=${message}`, '_blank', 'noopener,noreferrer')
}

const resetVisitorDraft = () => {
  visitorDraft.name = ''
  visitorDraft.phone = ''
  visitorDraft.observation = ''
  visitorDraft.watchedYoutube = false
}

const closeVisitorModal = () => {
  if (!visitorPending.value) visitorModalOpen.value = false
}

const openVisitorModal = () => {
  resetVisitorDraft()
  visitorModalOpen.value = true
}

const formatVisitorPhoneInput = () => {
  visitorDraft.phone = formatVisitorPhone(visitorDraft.phone)
}

const saveVisitor = async () => {
  if (!service.value || visitorPending.value) return
  if (!visitorDraft.name.trim()) {
    errorMessage.value = 'Informe o nome do visitante.'
    return
  }

  visitorPending.value = true
  errorMessage.value = ''
  try {
    const response = await addVisitor(service.value.id, visitorDraft.name, visitorDraft.phone, visitorDraft.observation, visitorDraft.watchedYoutube)
    service.value = response.data.service
    visitorModalOpen.value = false
    resetVisitorDraft()
    showSaved('Visitante adicionado.')
  } catch (error) {
    handleError(error)
  } finally {
    visitorPending.value = false
  }
}

const deleteVisitor = async (visitor: Visitor) => {
  if (!service.value || visitorPending.value || !window.confirm(`Excluir o visitante ${visitor.name}?`)) return
  visitorPending.value = true
  try {
    const response = await removeVisitor(service.value.id, visitor.id)
    service.value = response.data.service
    showSaved('Visitante excluído.')
  } catch (error) {
    handleError(error)
  } finally {
    visitorPending.value = false
  }
}

const openPhotoPicker = (source: 'camera' | 'gallery') => {
  if (source === 'camera') cameraInput.value?.click()
  else galleryInput.value?.click()
}

const photoExtension = (file: File) => {
  if (file.type === 'image/png') return 'png'
  if (file.type === 'image/webp') return 'webp'
  return 'jpg'
}

const uploadPhotos = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (!service.value || !files.length || photoPending.value) return

  photoPending.value = true
  errorMessage.value = ''
  let currentFileName = ''
  try {
    for (const [index, file] of files.entries()) {
      currentFileName = file.name
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        throw new Error('Use somente fotos JPG, PNG ou WebP.')
      }
      const pathname = `cultos/${church.value?.username}/${service.value.date}/${service.value.type}/foto-${Date.now()}-${index}.${photoExtension(file)}`
      const blob = await upload(pathname, file, {
        access: 'public',
        contentType: file.type,
        handleUploadUrl: `/api/services/${service.value.id}/photos/upload`
      })
      await registerPhoto(service.value.id, {
        pathname: blob.pathname,
        url: blob.url,
        contentType: file.type,
        size: file.size
      })
    }
    await loadService(false)
    showSaved(`${files.length} foto(s) adicionada(s).`)
  } catch (error) {
    const message = messageFor(error)
    errorMessage.value = currentFileName ? `Falha ao enviar ${currentFileName}: ${message}` : message
    console.error('Falha no upload da foto', error)
  } finally {
    photoPending.value = false
  }
}

const removePhoto = async (photo: { id: string }) => {
  if (!service.value || photoDeleting.value || !window.confirm('Excluir esta foto?')) return
  photoDeleting.value = photo.id
  try {
    await deletePhoto(service.value.id, photo.id)
    service.value.photos = service.value.photos.filter((item) => item.id !== photo.id)
    showSaved('Foto excluída.')
  } catch (error) {
    handleError(error)
  } finally {
    photoDeleting.value = null
  }
}

const shareVisitorsOnWhatsApp = () => {
  if (!service.value) return
  const message = encodeURIComponent(buildVisitorShareText(service.value, church.value?.name ?? 'Igreja'))
  window.open(`https://wa.me/?text=${message}`, '_blank', 'noopener,noreferrer')
}

const logoutAndRedirect = async () => {
  await logout()
  await navigateTo('/login')
}

onMounted(() => loadService())
onBeforeUnmount(closeFrequencyMonitor)
</script>

<template>
  <section class="container page-section service-page">
    <div class="service-toolbar">
      <div class="service-toolbar__title"><p class="eyebrow">{{ church?.name }}</p><h1>Registro de culto</h1></div>
      <div class="toolbar-actions">
        <NuxtLink class="button button--secondary" to="/relatorios">Relatório</NuxtLink>
        <button class="button button--secondary" type="button" :disabled="loading" @click="refreshService">Atualizar</button>
        <button class="button button--secondary" type="button" @click="logoutAndRedirect">Sair</button>
      </div>
    </div>

    <form v-if="!service && !loading" class="service-selector" @submit.prevent="loadService()">
      <div class="field field--compact"><label for="service-date">Data do culto</label><input id="service-date" v-model="selectedDate" type="date" aria-label="Data do culto" required></div>
      <div class="field field--compact"><label for="service-type">Tipo de culto</label><select id="service-type" v-model="selectedType" aria-label="Tipo de culto"><option v-for="item in serviceTypes" :key="item.value" :value="item.value">{{ item.label }}</option></select></div>
      <button class="button button--primary" type="submit" :disabled="loading">{{ loading ? 'Carregando...' : 'Abrir culto' }}</button>
    </form>

    <p v-if="errorMessage" class="form-error page-message" role="alert">{{ errorMessage }}</p>
    <p v-if="savedMessage" class="form-success page-message" role="status">{{ savedMessage }}</p>

    <template v-if="service">
      <div class="service-heading">
        <div class="service-heading__info" aria-label="Informações do culto">
          <span class="service-tag service-tag--date"><small>Data</small>{{ formatServiceDate(service.date) }}</span>
          <span class="service-tag service-tag--type">
            <small>Tipo</small>
            <span v-if="service.type === 'noite'" class="service-tag__icon" aria-hidden="true">🌙</span>
            <span v-else-if="service.type === 'ebd'" class="service-tag__icon" aria-hidden="true">☀️</span>
            {{ serviceTypeLabel(service.type) }}
          </span>
        </div>
        <div class="service-heading__actions">
          <button class="button button--secondary" type="button" aria-label="Fechar culto" title="Fechar culto" :disabled="actionPending || visitorPending" @click="closeService"><span class="action-label action-label--full">Fechar culto</span><span class="action-icon action-icon--mobile" aria-hidden="true">↩</span><span class="action-label action-label--mobile">Fechar</span></button>
          <button class="button button--monitor" type="button" aria-label="Monitorar frequência" title="Monitorar frequência" @click="openFrequencyMonitor"><span class="action-label action-label--full">Monitorar frequência</span><span class="action-icon action-icon--mobile" aria-hidden="true">◉</span><span class="action-label action-label--mobile">Monitorar</span></button>
          <button class="button button--visitor" type="button" aria-label="Cadastrar visitante" title="Cadastrar visitante" @click="openVisitorModal"><span class="action-label action-label--full">Cadastrar visitante</span><span class="action-icon action-icon--mobile" aria-hidden="true">👤</span><span class="action-label action-label--mobile">Visitante</span></button>
          <button class="button button--whatsapp" type="button" aria-label="Compartilhar no WhatsApp" title="Compartilhar no WhatsApp" @click="shareServiceOnWhatsApp"><span class="action-label action-label--full">Compartilhar no WhatsApp</span><span class="action-icon action-icon--mobile" aria-hidden="true">↗</span><span class="action-label action-label--mobile">WhatsApp</span></button>
          <button class="danger-button" type="button" aria-label="Excluir culto" title="Excluir culto" :disabled="actionPending" @click="removeCurrentService"><span class="action-label action-label--full">Excluir culto</span><span class="action-icon action-icon--mobile" aria-hidden="true">×</span></button>
        </div>
      </div>

      <details class="service-section service-accordion" open>
        <summary class="accordion-summary"><span><strong>Frequência</strong><small>Contagem do culto</small></span><span class="accordion-icon" aria-hidden="true">⌄</span></summary>
        <div class="accordion-content">
          <div class="frequency-grid">
          <article v-for="item in frequencyItems" :key="item.key" class="frequency-card">
            <div class="frequency-card__label"><FrequencyIcon :type="item.key" /><span>{{ item.label }}</span></div>
            <div class="frequency-manual-control">
              <input v-model.number="frequencyDrafts[item.key]" class="frequency-input" type="number" min="0" step="1" :aria-label="`Informar ${item.label}`">
              <button class="frequency-save-button" type="button" :disabled="actionPending" :aria-label="`Iniciar contagem de ${item.label}`" @click="setFrequencyValue(item.key)">Iniciar</button>
            </div>
            <div class="counter-actions">
              <button v-for="option in frequencyOptions" :key="option" class="counter-button" :class="option > 0 ? 'counter-button--increase' : 'counter-button--decrease'" type="button" :aria-label="`${option > 0 ? 'Aumentar' : 'Diminuir'} ${item.label} em ${Math.abs(option)}`" :disabled="actionPending || (option < 0 && service.frequency[item.key] < Math.abs(option))" @click="updateFrequency(item.key, option)">{{ option > 0 ? `+${option}` : `−${Math.abs(option)}` }}</button>
            </div>
          </article>
          </div>
        </div>
      </details>

      <details class="service-section service-accordion">
        <summary class="accordion-summary"><span><strong>Lista de Louvores</strong><small>{{ service.songs.length }} registrado(s)</small></span><span class="accordion-icon" aria-hidden="true">⌄</span></summary>
        <div class="accordion-content">
        <p class="section-helper">Busque por número ou por palavras do nome do louvor. Os resultados das coletâneas são ranqueados por relevância.</p>
        <div class="song-group-control">
          <label for="song-group">Grupo responsável</label>
          <select id="song-group" v-model="selectedSongGroup" class="song-group-select">
            <option v-for="group in worshipGroups" :key="group.value" :value="group.value">{{ group.label }}</option>
          </select>
          <button class="button button--secondary" type="button" :disabled="songPending" @click="addGroupToService">Adicionar grupo</button>
        </div>
        <div class="inline-form autocomplete-field">
          <input v-model="songSearch" type="search" placeholder="Número ou nome do louvor" @input="findSongs">
          <div v-if="songOptions.length" class="suggestions"><button v-for="song in songOptions" :key="`${song.source ?? 'catalog'}-${song.id}`" type="button" @click="addSongToService(song)"><strong>{{ song.isLoose ? 'Avulso' : song.number }}</strong><span>{{ song.name }}<small v-if="song.collectionName">{{ song.collectionName }}</small></span></button></div>
        </div>
        <ul v-if="service.songs.length" class="record-list">
          <li v-for="song in service.songs" :key="song.id" :class="{ 'song-group-record': song.kind === 'group' }">
            <span v-if="song.kind === 'group'" class="song-group-record__label">{{ worshipGroups.find((group) => group.value === song.group)?.label ?? song.group }}</span>
            <span v-else class="song-record-label"><span><strong>{{ song.isLoose ? 'Avulso' : song.number }}</strong> — {{ song.name }}</span><small v-if="song.collectionName">{{ song.collectionName }}</small><small v-if="song.group">{{ worshipGroups.find((group) => group.value === song.group)?.label }}</small></span>
            <button class="icon-button" type="button" :aria-label="`Remover ${song.kind === 'group' ? 'grupo' : song.name}`" @click="removeSongFromService(song)">×</button>
          </li>
        </ul>
        <p v-else class="empty-state">Nenhum louvor registrado neste culto.</p>
        <div class="section-actions">
          <button class="button button--whatsapp button--whatsapp-secondary" type="button" @click="shareSongListOnWhatsApp">Compartilhar louvores</button>
        </div>
        </div>
      </details>

      <details class="service-section service-accordion">
        <summary class="accordion-summary"><span><strong>Responsáveis</strong><small>{{ service.participants.worship.length + service.participants.word.length + service.participants.gate.length }} registrado(s)</small></span><span class="accordion-icon" aria-hidden="true">⌄</span></summary>
        <div class="accordion-content">
        <p class="section-helper">O mesmo membro pode participar de mais de uma função.</p>
        <div class="participant-grid">
          <article v-for="role in participantRoles" :key="role.key" class="participant-card">
            <h3>{{ role.label }}</h3>
            <div class="inline-form autocomplete-field"><input v-model="memberDrafts[role.key]" type="text" :placeholder="`Nome no ${role.label.toLowerCase()}`" @input="findMembers(role.key)"><div v-if="memberOptions[role.key].length" class="suggestions"><button v-for="member in memberOptions[role.key]" :key="member.id" type="button" @click="selectMember(role.key, member)">{{ member.name }}</button></div></div>
            <button class="button button--primary add-member-button" type="button" :disabled="memberPending[role.key]" @click="addMemberToRole(role.key)">{{ memberPending[role.key] ? 'Adicionando...' : 'Adicionar participante' }}</button>
            <ul v-if="service.participants[role.key].length" class="record-list compact-list"><li v-for="member in service.participants[role.key]" :key="member.id"><span>{{ member.name }}</span><button class="icon-button" type="button" :aria-label="`Remover ${member.name}`" @click="removeMemberFromRole(role.key, member)">×</button></li></ul>
            <p v-else class="empty-state">Nenhum participante.</p>
          </article>
        </div>
        </div>
      </details>

      <details class="service-section service-accordion">
        <summary class="accordion-summary"><span><strong>Registro fotográfico</strong><small>{{ service.photos.length }} foto(s) registrada(s)</small></span><span class="accordion-icon" aria-hidden="true">⌄</span></summary>
        <div class="accordion-content photo-section-content">
          <p class="section-helper">Abra a câmera do celular ou escolha imagens da galeria para registrar este culto.</p>
          <input ref="cameraInput" class="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" multiple @change="uploadPhotos">
          <input ref="galleryInput" class="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" multiple @change="uploadPhotos">
          <div class="photo-actions">
            <button class="button button--primary" type="button" :disabled="photoPending" @click="openPhotoPicker('camera')">{{ photoPending ? 'Enviando fotos...' : 'Abrir câmera' }}</button>
            <button class="button button--secondary" type="button" :disabled="photoPending" @click="openPhotoPicker('gallery')">Escolher da galeria</button>
          </div>
          <div v-if="service.photos.length" class="photo-grid">
            <figure v-for="photo in service.photos" :key="photo.id" class="photo-card">
              <img :src="photo.url" :alt="`Registro fotográfico do culto de ${formatServiceDate(service.date)}`" loading="lazy">
              <button class="photo-card__remove" type="button" :disabled="photoDeleting === photo.id" :aria-label="'Excluir foto'" @click="removePhoto(photo)">×</button>
            </figure>
          </div>
          <p v-else class="empty-state">Nenhuma foto registrada neste culto.</p>
        </div>
      </details>

      <details class="service-section service-accordion">
        <summary class="accordion-summary"><span><strong>Observação</strong><small>Campo opcional</small></span><span class="accordion-icon" aria-hidden="true">⌄</span></summary>
        <div class="accordion-content">
          <p class="section-helper">Registre qualquer informação importante sobre este culto.</p>
          <div class="field observation-field">
            <label for="service-observation">Observação</label>
            <textarea id="service-observation" v-model="service.observation" rows="5" maxlength="5000" placeholder="Digite uma observação (opcional)" :disabled="observationPending" @blur="saveObservation"></textarea>
            <small class="field-hint">{{ service.observation.length }}/5000</small>
          </div>
        </div>
      </details>

      <details class="service-section service-accordion">
        <summary class="accordion-summary"><span><strong>Visitantes</strong><small>{{ service.visitors.length }} registrado(s)</small></span><span class="accordion-icon" aria-hidden="true">⌄</span></summary>
        <div class="accordion-content">
          <p class="section-helper">Cadastros feitos neste culto. Visitantes com o mesmo nome podem ser registrados.</p>
          <ul v-if="service.visitors.length" class="record-list visitor-list">
            <li v-for="visitor in service.visitors" :key="visitor.id">
              <span class="visitor-record-label"><strong>{{ visitor.name }}</strong><small v-if="visitor.phone">{{ visitor.phone }}</small><small v-if="visitor.watchedYoutube" class="visitor-youtube-status">Assistiu pelo YouTube</small><small v-if="visitor.observation">{{ visitor.observation }}</small></span>
              <button class="icon-button" type="button" :aria-label="`Excluir visitante ${visitor.name}`" :disabled="visitorPending" @click="deleteVisitor(visitor)">×</button>
            </li>
          </ul>
          <p v-else class="empty-state">Nenhum visitante registrado.</p>
          <div class="section-actions">
            <button class="button button--whatsapp button--whatsapp-secondary" type="button" @click="shareVisitorsOnWhatsApp">Compartilhar visitantes</button>
          </div>
        </div>
      </details>
    </template>

    <Teleport to="body">
      <div v-if="frequencyMonitorOpen" class="frequency-monitor" role="dialog" aria-modal="true" aria-labelledby="frequency-monitor-title">
        <div class="frequency-monitor__content">
          <div class="frequency-monitor__header">
            <div>
              <p class="eyebrow">{{ church?.name }}</p>
              <div class="frequency-monitor__title-row">
                <h2 id="frequency-monitor-title">Frequência do culto</h2>
                <span class="frequency-monitor__live" aria-label="Monitoramento ativo"><span aria-hidden="true"></span>Monitorando</span>
              </div>
              <p class="frequency-monitor__context">
                {{ formatServiceDate(service?.date ?? selectedDate) }} · {{ serviceTypeLabel(service?.type ?? selectedType) }}
              </p>
            </div>
            <button class="frequency-monitor__close" type="button" aria-label="Fechar monitoramento" @click="closeFrequencyMonitor">×</button>
          </div>

          <div class="frequency-monitor__cards">
            <article v-for="item in frequencyItems" :key="item.key" class="frequency-monitor__card">
              <div class="frequency-monitor__label"><FrequencyIcon :type="item.key" /><span>{{ item.label }}</span></div>
              <strong>{{ service?.frequency[item.key] ?? 0 }}</strong>
            </article>
          </div>

          <div class="frequency-monitor__totals">
            <article class="frequency-monitor__total-visitors">
              <span>Total de Visitantes</span>
              <strong>{{ frequencyMonitorTotals.visitors }}</strong>
            </article>
            <article class="frequency-monitor__total-members">
              <span>Total de Membros</span>
              <strong>{{ frequencyMonitorTotals.members }}</strong>
            </article>
            <article class="frequency-monitor__total-general">
              <span>Total Geral</span>
              <strong>{{ frequencyMonitorTotals.general }}</strong>
              <small class="frequency-monitor__percentages">Membros: {{ frequencyMonitorPercentages.members }}% · Visitantes: {{ frequencyMonitorPercentages.visitors }}%</small>
            </article>
          </div>

          <p class="frequency-monitor__status" role="status">
            Atualização automática a cada 5 segundos<span v-if="frequencyMonitorPending"> · Atualizando...</span>
          </p>
        </div>
      </div>
    </Teleport>

    <Teleport to="body">
      <div v-if="visitorModalOpen" class="visitor-modal" role="dialog" aria-modal="true" aria-labelledby="visitor-modal-title" @click.self="closeVisitorModal">
        <form class="visitor-modal__content" @submit.prevent="saveVisitor">
          <div class="visitor-modal__header">
            <div>
              <p class="eyebrow">{{ church?.name }}</p>
              <h2 id="visitor-modal-title">Cadastrar visitante</h2>
            </div>
            <button class="frequency-monitor__close" type="button" aria-label="Fechar cadastro de visitante" @click="closeVisitorModal">×</button>
          </div>
          <div class="visitor-modal__fields">
            <div class="field"><label for="visitor-name">Nome *</label><input id="visitor-name" v-model="visitorDraft.name" type="text" maxlength="120" required autofocus></div>
            <div class="field"><label for="visitor-phone">Celular</label><input id="visitor-phone" v-model="visitorDraft.phone" type="tel" inputmode="numeric" placeholder="(99) 99999-9999" maxlength="15" @input="formatVisitorPhoneInput"></div>
            <div class="field"><label for="visitor-observation">Observação</label><textarea id="visitor-observation" v-model="visitorDraft.observation" rows="4" maxlength="5000" placeholder="Observação (opcional)"></textarea></div>
            <label class="checkbox-field"><input v-model="visitorDraft.watchedYoutube" type="checkbox"><span>Assistiu o culto pelo YouTube</span></label>
          </div>
          <button class="button button--primary" type="submit" :disabled="visitorPending">{{ visitorPending ? 'Salvando...' : 'Salvar visitante' }}</button>
        </form>
      </div>
    </Teleport>
  </section>
</template>

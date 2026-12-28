<script setup lang="ts">
import type { FrequencyReport } from '~/composables/useReport'

definePageMeta({ middleware: 'auth' })

const { church, logout } = useAuth()
const { getFrequencyReport, updateMemberCounts } = useReport()
const now = new Date()
const selectedMonth = ref(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`)
const report = ref<FrequencyReport | null>(null)
const loading = ref(false)
const errorMessage = ref('')
const membershipPending = ref(false)
const membershipMessage = ref('')
const memberDrafts = reactive({ adults: 0, children: 0 })

const monthLabel = computed(() => {
  const [year, month] = selectedMonth.value.split('-').map(Number)
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1))
})

const formatNumber = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
const weekdayDisplayOrder = ['Sábado', 'Domingo — EBD', 'Domingo — Culto à noite', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira']
const visibleWeekdays = computed(() => (report.value?.byWeekday ?? [])
  .filter((day) => day.label !== 'Sexta-feira')
  .sort((a, b) => weekdayDisplayOrder.indexOf(a.label) - weekdayDisplayOrder.indexOf(b.label)))
const weekdayChartMax = computed(() => Math.max(10, ...visibleWeekdays.value.map((day) => day.average)))
const participationChartMax = 100
const weeklyChartMax = computed(() => Math.max(10, ...(report.value?.byWeek.map((week) => week.average) ?? [])))
const averageForLabels = (labels: string[]) => {
  const days = visibleWeekdays.value.filter((day) => labels.includes(day.label) && day.services)
  const services = days.reduce((sum, day) => sum + day.services, 0)
  return services ? Number((days.reduce((sum, day) => sum + day.total, 0) / services).toFixed(2)) : 0
}
const weekdayAverage = computed(() => averageForLabels(['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira']))
const weekendAverage = computed(() => averageForLabels(['Domingo — EBD', 'Domingo — Culto à noite', 'Sábado']))
const weeklyAverage = computed(() => {
  const weeks = report.value?.byWeek ?? []
  return weeks.length ? Number((weeks.reduce((sum, week) => sum + week.average, 0) / weeks.length).toFixed(2)) : 0
})
const overallAdultParticipation = computed(() => {
  const total = church.value?.memberCounts?.adults ?? 0
  return total && report.value ? Number(((report.value.averages.adults / total) * 100).toFixed(2)) : 0
})
const overallChildParticipation = computed(() => {
  const total = church.value?.memberCounts?.children ?? 0
  return total && report.value ? Number(((report.value.averages.children / total) * 100).toFixed(2)) : 0
})
const weekdayChartLabel = (label: string) => ({
  'Domingo — EBD': 'EBD',
  'Domingo — Culto à noite': 'D Noite',
  'Segunda-feira': 'Segunda',
  'Terça-feira': 'Terça',
  'Quarta-feira': 'Quarta',
  'Quinta-feira': 'Quinta',
  'Sábado': 'Sábado'
}[label] ?? label)
const weekdayDisplayLabel = (label: string) => ({
  'Domingo — EBD': 'EBD',
  'Domingo — Culto à noite': 'D Noite'
}[label] ?? label)
const weekdayChartClass = (label: string) => ({
  'Domingo — EBD': 'report-chart__bar--ebd',
  'Domingo — Culto à noite': 'report-chart__bar--night',
  'Sábado': 'report-chart__bar--saturday'
}[label] ?? 'report-chart__bar--default')

const syncMemberDrafts = () => {
  memberDrafts.adults = church.value?.memberCounts?.adults ?? 0
  memberDrafts.children = church.value?.memberCounts?.children ?? 0
}

const saveMemberCounts = async () => {
  if (membershipPending.value) return
  membershipPending.value = true
  membershipMessage.value = ''
  errorMessage.value = ''
  try {
    const response = await updateMemberCounts(Number(memberDrafts.adults), Number(memberDrafts.children))
    if (church.value) church.value.memberCounts = response.data.memberCounts
    membershipMessage.value = 'Quantidade de membros salva.'
  } catch {
    errorMessage.value = 'Não foi possível salvar a quantidade de membros.'
  } finally {
    membershipPending.value = false
  }
}

const saveAndLoadReport = async () => {
  await saveMemberCounts()
  if (!errorMessage.value) await loadReport()
}

const loadReport = async () => {
  loading.value = true
  errorMessage.value = ''
  try {
    report.value = (await getFrequencyReport(selectedMonth.value)).data.report
  } catch {
    report.value = null
    errorMessage.value = 'Não foi possível carregar o relatório.'
  } finally {
    loading.value = false
  }
}

const logoutAndRedirect = async () => {
  await logout()
  await navigateTo('/login')
}

onMounted(() => {
  syncMemberDrafts()
  void loadReport()
})
</script>

<template>
  <section class="container page-section report-page">
    <div class="service-toolbar">
      <div class="service-toolbar__title"><p class="eyebrow">{{ church?.name }}</p><h1>Relatório de frequência</h1></div>
      <div class="toolbar-actions">
        <NuxtLink class="button button--secondary" to="/cultos">Cultos</NuxtLink>
        <button class="button button--secondary" type="button" @click="logoutAndRedirect">Sair</button>
      </div>
    </div>

    <form class="report-selector report-selector--membership" @submit.prevent="saveAndLoadReport">
      <div class="field"><label for="report-month">Mês e ano</label><input id="report-month" v-model="selectedMonth" type="month" required></div>
      <div class="field"><label for="member-adults">Membros adultos da igreja</label><input id="member-adults" v-model.number="memberDrafts.adults" type="number" min="0" step="1" required></div>
      <div class="field"><label for="member-children">Membros crianças da igreja</label><input id="member-children" v-model.number="memberDrafts.children" type="number" min="0" step="1" required></div>
      <button class="button button--primary" type="submit" :disabled="loading || membershipPending">{{ loading || membershipPending ? 'Salvando...' : 'Salvar e gerar' }}</button>
    </form>
    <p v-if="errorMessage" class="form-error page-message" role="alert">{{ errorMessage }}</p>
    <p v-if="membershipMessage" class="form-success page-message" role="status">{{ membershipMessage }}</p>

    <template v-if="report">
      <div class="report-heading">
        <div><p class="eyebrow">Resumo do período</p><h2>{{ monthLabel }}</h2><p>{{ report.serviceCount }} culto(s) registrado(s)</p></div>
      </div>
      <div class="report-metric-grid">
        <article class="report-metric report-metric--highlight"><span>Média do período</span><strong>{{ formatNumber(report.averages.total) }}</strong><small>pessoas por culto</small></article>
        <article class="report-metric"><span>M Adultos · {{ formatNumber(overallAdultParticipation) }}% participantes</span><strong>{{ formatNumber(report.averages.adults) }}</strong><small>média por culto</small></article>
        <article class="report-metric"><span>M CIAS · {{ formatNumber(overallChildParticipation) }}% participantes</span><strong>{{ formatNumber(report.averages.children) }}</strong><small>média por culto</small></article>
        <article class="report-metric"><span>Vis</span><strong>{{ formatNumber(report.averages.visitors) }}</strong><small>média por culto</small></article>
        <article class="report-metric"><span>CIAS Vis</span><strong>{{ formatNumber(report.averages.visitingChildren) }}</strong><small>média por culto</small></article>
        <article class="report-metric report-metric--visitor"><span>% Vis</span><strong>{{ formatNumber(report.visitorPercentage) }}%</strong><small>do total de presentes</small></article>
      </div>

      <section class="report-section">
        <div class="section-heading"><div><h2>Média de frequência por dia da semana</h2><p>Presença média por culto registrado em cada dia.</p></div></div>
        <div class="report-chart" role="img" aria-label="Gráfico de média total de presentes por dia da semana">
          <div class="report-chart__axis-label">Média total</div>
          <div class="report-chart__legend" aria-label="Legenda das médias"><span><i class="report-chart__legend-line report-chart__legend-line--weekday"></i>Segunda a quinta: {{ formatNumber(weekdayAverage) }}</span><span><i class="report-chart__legend-line report-chart__legend-line--weekend"></i>Fim de semana: {{ formatNumber(weekendAverage) }}</span></div>
          <div class="report-chart__legend report-chart__legend--bars" aria-label="Legenda das barras"><span><i class="report-chart__legend-color report-chart__legend-color--ebd"></i>EBD</span><span><i class="report-chart__legend-color report-chart__legend-color--night"></i>Domingo à noite</span><span><i class="report-chart__legend-color report-chart__legend-color--saturday"></i>Sábado</span><span><i class="report-chart__legend-color report-chart__legend-color--default"></i>Demais dias</span></div>
          <svg viewBox="0 0 760 300" preserveAspectRatio="none" aria-hidden="true">
            <line x1="42" y1="24" x2="42" y2="245" class="report-chart__axis" />
            <line x1="42" y1="245" x2="750" y2="245" class="report-chart__axis" />
            <text x="34" y="249" text-anchor="end" class="report-chart__scale">0</text>
            <text x="34" y="30" text-anchor="end" class="report-chart__scale">{{ formatNumber(weekdayChartMax) }}</text>
            <line x1="338" :y1="245 - (weekdayAverage / weekdayChartMax) * 205" x2="750" :y2="245 - (weekdayAverage / weekdayChartMax) * 205" class="report-chart__average-line report-chart__average-line--weekday" />
            <line x1="42" :y1="245 - (weekendAverage / weekdayChartMax) * 205" x2="338" :y2="245 - (weekendAverage / weekdayChartMax) * 205" class="report-chart__average-line report-chart__average-line--weekend" />
            <g v-for="(day, index) in visibleWeekdays" :key="`chart-${day.label}`">
              <rect :x="55 + index * 98" :y="245 - (day.average / weekdayChartMax) * 205" width="58" :height="(day.average / weekdayChartMax) * 205" rx="5" class="report-chart__bar" :class="weekdayChartClass(day.label)" />
              <text :x="84 + index * 98" y="264" text-anchor="middle" class="report-chart__label">{{ weekdayChartLabel(day.label) }}</text>
              <text :x="84 + index * 98" :y="238 - (day.average / weekdayChartMax) * 205" text-anchor="middle" class="report-chart__value">{{ formatNumber(day.average) }}</text>
            </g>
          </svg>
        </div>
        <div class="report-table-wrap"><table class="report-table"><thead><tr><th>Dia</th><th>Cultos</th><th>M Adultos</th><th>M CIAS</th><th>Vis</th><th>CIAS Vis</th><th>% Vis</th><th>Média total</th></tr></thead><tbody><tr v-for="day in visibleWeekdays" :key="day.label"><td>{{ weekdayDisplayLabel(day.label) }}</td><td>{{ day.services }}</td><td>{{ formatNumber(day.adults) }}</td><td>{{ formatNumber(day.children) }}</td><td>{{ formatNumber(day.visitors) }}</td><td>{{ formatNumber(day.visitingChildren) }}</td><td>{{ formatNumber(day.visitorPercentage) }}%</td><td><strong>{{ formatNumber(day.average) }}</strong></td></tr></tbody></table></div>
      </section>

      <section class="report-section">
        <div class="section-heading"><div><h2>Comparação com os membros da igreja</h2><p>Percentual calculado sobre a quantidade de membros cadastrada acima.</p></div></div>
        <div class="report-chart" role="img" aria-label="Gráfico de percentual de participação por dia da semana">
          <div class="report-chart__axis-label">% participação</div>
          <div class="report-chart__legend report-chart__legend--bars" aria-label="Legenda das barras"><span><i class="report-chart__legend-color report-chart__legend-color--ebd"></i>EBD</span><span><i class="report-chart__legend-color report-chart__legend-color--night"></i>Domingo à noite</span><span><i class="report-chart__legend-color report-chart__legend-color--saturday"></i>Sábado</span><span><i class="report-chart__legend-color report-chart__legend-color--default"></i>Demais dias</span></div>
          <svg viewBox="0 0 760 300" preserveAspectRatio="none" aria-hidden="true">
            <line x1="42" y1="24" x2="42" y2="245" class="report-chart__axis" />
            <line x1="42" y1="245" x2="750" y2="245" class="report-chart__axis" />
            <line x1="42" y1="189.75" x2="750" y2="189.75" class="report-chart__grid-line" />
            <line x1="42" y1="134.5" x2="750" y2="134.5" class="report-chart__grid-line" />
            <line x1="42" y1="79.25" x2="750" y2="79.25" class="report-chart__grid-line" />
            <text x="34" y="249" text-anchor="end" class="report-chart__scale">0%</text>
            <text x="34" y="194" text-anchor="end" class="report-chart__scale">25%</text>
            <text x="34" y="139" text-anchor="end" class="report-chart__scale">50%</text>
            <text x="34" y="84" text-anchor="end" class="report-chart__scale">75%</text>
            <text x="34" y="30" text-anchor="end" class="report-chart__scale">100%</text>
            <g v-for="(day, index) in visibleWeekdays" :key="`participation-chart-${day.label}`">
              <rect :x="55 + index * 98" :y="245 - (day.memberParticipation / participationChartMax) * 205" width="58" :height="(day.memberParticipation / participationChartMax) * 205" rx="5" class="report-chart__bar" :class="weekdayChartClass(day.label)" />
              <text :x="84 + index * 98" y="264" text-anchor="middle" class="report-chart__label">{{ weekdayChartLabel(day.label) }}</text>
              <text :x="84 + index * 98" :y="238 - (day.memberParticipation / participationChartMax) * 205" text-anchor="middle" class="report-chart__value">{{ formatNumber(day.memberParticipation) }}%</text>
            </g>
          </svg>
        </div>
        <div class="report-table-wrap"><table class="report-table"><thead><tr><th>Cultos</th><th>M Adultos</th><th>% Part.</th><th>M CIAS</th><th>% Part.</th><th>Subtotal</th><th>% Part. total</th></tr></thead><tbody><tr v-for="day in visibleWeekdays" :key="`comparison-${day.label}`"><td>{{ weekdayDisplayLabel(day.label) }}</td><template v-if="day.services"><td>{{ formatNumber(day.adults) }}</td><td>{{ formatNumber(day.adultParticipation) }}%</td><td>{{ formatNumber(day.children) }}</td><td>{{ formatNumber(day.childParticipation) }}%</td><td>{{ formatNumber(day.memberAverage) }}</td><td>{{ formatNumber(day.memberParticipation) }}%</td></template><template v-else><td>—</td><td>—</td><td>—</td><td>—</td><td>—</td><td>—</td></template></tr></tbody></table></div>
      </section>

      <section class="report-section">
        <div class="section-heading"><div><h2>Média de frequência durante a semana</h2><p>Média de presentes por semana com culto registrado no período.</p></div></div>
        <div v-if="report.byWeek.length" class="report-chart" role="img" aria-label="Gráfico de média total de presentes por semana">
          <div class="report-chart__axis-label">Média total</div>
          <svg viewBox="0 0 760 300" preserveAspectRatio="none" aria-hidden="true">
            <line x1="42" y1="24" x2="42" y2="245" class="report-chart__axis" />
            <line x1="42" y1="245" x2="750" y2="245" class="report-chart__axis" />
            <text x="34" y="249" text-anchor="end" class="report-chart__scale">0</text>
            <text x="34" y="30" text-anchor="end" class="report-chart__scale">{{ formatNumber(weeklyChartMax) }}</text>
            <line x1="42" :y1="245 - (weeklyAverage / weeklyChartMax) * 205" x2="750" :y2="245 - (weeklyAverage / weeklyChartMax) * 205" class="report-chart__average-line" />
            <text x="748" :y="238 - (weeklyAverage / weeklyChartMax) * 205" text-anchor="end" class="report-chart__average-label">Média {{ formatNumber(weeklyAverage) }}</text>
            <g v-for="(week, index) in report.byWeek" :key="`weekly-chart-${week.label}`">
              <rect :x="55 + index * 98" :y="245 - (week.average / weeklyChartMax) * 205" width="58" :height="(week.average / weeklyChartMax) * 205" rx="5" class="report-chart__bar report-chart__bar--default" />
              <text :x="84 + index * 98" y="264" text-anchor="middle" class="report-chart__label">{{ week.label }}</text>
              <text :x="84 + index * 98" :y="238 - (week.average / weeklyChartMax) * 205" text-anchor="middle" class="report-chart__value">{{ formatNumber(week.average) }}</text>
            </g>
          </svg>
        </div>
        <div v-if="report.byWeek.length" class="report-table-wrap"><table class="report-table"><thead><tr><th>Semana</th><th>Cultos</th><th>M Adultos</th><th>M CIAS</th><th>Vis</th><th>CIAS Vis</th><th>% Vis</th><th>Média total</th></tr></thead><tbody><tr v-for="week in report.byWeek" :key="week.label"><td>{{ week.label }}</td><td>{{ week.services }}</td><td>{{ formatNumber(week.adults) }}</td><td>{{ formatNumber(week.children) }}</td><td>{{ formatNumber(week.visitors) }}</td><td>{{ formatNumber(week.visitingChildren) }}</td><td>{{ formatNumber(week.visitorPercentage) }}%</td><td><strong>{{ formatNumber(week.average) }}</strong></td></tr></tbody></table></div>
        <p v-else class="empty-state">Nenhum culto registrado neste período.</p>
      </section>
    </template>
  </section>
</template>

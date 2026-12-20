<script setup lang="ts">
import { formatServiceDate, serviceTypeLabel } from '~/composables/useService'

type GalleryPhoto = {
  id: string
  url: string
  contentType: string
  createdAt: string
}

type Gallery = {
  churchName: string
  date: string
  type: 'madrugada' | 'meio-dia' | 'noite' | 'ebd'
  frequency: {
    adults: number
    visitors: number
    children: number
    visitingChildren: number
  }
  photos: GalleryPhoto[]
}

const route = useRoute()
const { data, error } = await useFetch<{ data: { gallery: Gallery } }>(`/api/public/services/${route.params.id}/photos`)

if (error.value || !data.value?.data.gallery) {
  throw createError({ statusCode: 404, statusMessage: 'Galeria não encontrada.' })
}

const gallery = computed(() => data.value!.data.gallery)
const galleryTitle = computed(() => `${gallery.value.churchName} — Registro fotográfico`)
const galleryDescription = computed(() => `${gallery.value.photos.length} fotos do culto de ${formatServiceDate(gallery.value.date)}.`)
const frequencyCards = [
  { key: 'adults', label: 'Membros adultos' },
  { key: 'visitors', label: 'Membros visitantes' },
  { key: 'children', label: 'Crianças membros' },
  { key: 'visitingChildren', label: 'Crianças visitantes' }
] as const
const frequencySummary = computed(() => {
  const frequency = gallery.value.frequency
  const visitors = frequency.visitors + frequency.visitingChildren
  const total = frequency.adults + frequency.visitors + frequency.children + frequency.visitingChildren
  return {
    total,
    visitorPercentage: total ? Math.round((visitors / total) * 100) : 0
  }
})

useSeoMeta({
  title: galleryTitle,
  description: galleryDescription,
  ogTitle: galleryTitle,
  ogDescription: galleryDescription,
  ogImage: computed(() => gallery.value.photos[0]?.url),
  ogType: 'website',
  twitterCard: 'summary_large_image',
  twitterImage: computed(() => gallery.value.photos[0]?.url)
})
</script>

<template>
  <main class="public-gallery">
    <div class="public-gallery__header">
      <p class="eyebrow">{{ gallery.churchName }}</p>
      <h1>Registro fotográfico</h1>
      <p class="public-gallery__context">{{ formatServiceDate(gallery.date) }} · {{ serviceTypeLabel(gallery.type) }}</p>
      <p class="public-gallery__count">{{ gallery.photos.length }} foto(s)</p>
    </div>

    <section class="public-gallery__frequency" aria-label="Frequência do culto">
      <article v-for="item in frequencyCards" :key="item.key" class="public-gallery__frequency-card">
        <span>{{ item.label }}</span>
        <strong>{{ gallery.frequency[item.key] }}</strong>
      </article>
      <article class="public-gallery__frequency-card public-gallery__frequency-card--total">
        <span>Total geral</span>
        <strong>{{ frequencySummary.total }}</strong>
        <small>{{ frequencySummary.visitorPercentage }}% de visitantes</small>
      </article>
    </section>

    <div class="public-gallery__grid">
      <a v-for="(photo, index) in gallery.photos" :key="photo.id" class="public-gallery__photo" :href="photo.url" target="_blank" rel="noopener noreferrer">
        <img :src="photo.url" :alt="`Foto ${index + 1} do registro fotográfico`" loading="lazy">
      </a>
    </div>
  </main>
</template>

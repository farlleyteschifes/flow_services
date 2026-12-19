import { ObjectId, type ObjectId as ObjectIdType } from 'mongodb'
import { badRequest, notFound } from './api-error'
import { servicePhotosCollection, servicesCollection } from '../database/collections'
import type { ChurchDocument, ServiceDocument } from '../database/models'

export const PHOTO_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export type PhotoContentType = (typeof PHOTO_CONTENT_TYPES)[number]

export function photoPrefix(church: ChurchDocument, service: ServiceDocument) {
  return `cultos/${church.username}/${service.dateKey}/${service.type}/`
}

export function validatePhotoContentType(value: unknown): PhotoContentType {
  if (typeof value !== 'string' || !PHOTO_CONTENT_TYPES.includes(value as PhotoContentType)) {
    throw badRequest('Formato de imagem não suportado. Use JPG, PNG ou WebP.', {
      contentType: ['Use uma imagem JPG, PNG ou WebP.']
    })
  }

  return value as PhotoContentType
}

export function validatePhotoPathname(value: unknown, prefix: string) {
  if (typeof value !== 'string' || !value.startsWith(prefix) || value.length > prefix.length + 180) {
    throw badRequest('O caminho da foto é inválido.')
  }

  return value
}

export async function findOwnedService(serviceId: string | undefined, churchId: ObjectIdType) {
  if (!serviceId || !/^[a-f\d]{24}$/i.test(serviceId)) throw notFound('Culto não encontrado.')
  const service = await (await servicesCollection()).findOne({ _id: new ObjectId(serviceId), churchId })
  if (!service) throw notFound('Culto não encontrado.')
  return service
}

export async function findOwnedPhoto(photoId: string | undefined, churchId: ObjectIdType) {
  if (!photoId || !/^[a-f\d]{24}$/i.test(photoId)) throw notFound('Foto não encontrada.')
  const photo = await (await servicePhotosCollection()).findOne({ _id: new ObjectId(photoId), churchId })
  if (!photo) throw notFound('Foto não encontrada.')
  return photo
}

import { ObjectId } from 'mongodb'
import { getRouterParam, readBody, setResponseStatus } from 'h3'
import { servicePhotosCollection } from '../../../../database/collections'
import { badRequest } from '../../../../utils/api-error'
import { apiError, apiSuccess } from '../../../../utils/api-response'
import { getAuthenticatedChurch, requireCsrfToken } from '../../../../utils/auth'
import { findOwnedService, photoPrefix, validatePhotoContentType, validatePhotoPathname } from '../../../../utils/service-photos'

type PhotoBody = { pathname?: unknown, url?: unknown, contentType?: unknown, size?: unknown }

export default defineEventHandler(async (event) => {
  try {
    requireCsrfToken(event)
    const { church } = await getAuthenticatedChurch(event)
    const service = await findOwnedService(getRouterParam(event, 'id'), church._id!)
    const body = await readBody<PhotoBody>(event)
    const pathname = validatePhotoPathname(body?.pathname, photoPrefix(church, service))
    const contentType = validatePhotoContentType(body?.contentType)
    const url = typeof body?.url === 'string' ? body.url : ''
    const size = Number(body?.size)

    if (!url || !Number.isInteger(size) || size <= 0 || size > 15 * 1024 * 1024) {
      throw badRequest('Metadados da foto inválidos.')
    }

    const photo = {
      _id: new ObjectId(),
      churchId: church._id!,
      serviceId: service._id!,
      pathname,
      url,
      contentType,
      size,
      createdAt: new Date()
    }
    await (await servicePhotosCollection()).insertOne(photo)
    setResponseStatus(event, 201)
    return apiSuccess({ photo: { id: photo._id.toHexString(), url, contentType, size, createdAt: photo.createdAt } })
  } catch (error) {
    return apiError(event, error)
  }
})

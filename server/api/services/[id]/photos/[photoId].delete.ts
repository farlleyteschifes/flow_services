import { del } from '@vercel/blob'
import { getRouterParam } from 'h3'
import { servicePhotosCollection } from '../../../../database/collections'
import { apiError, apiSuccess } from '../../../../utils/api-response'
import { getAuthenticatedChurch, requireCsrfToken } from '../../../../utils/auth'
import { findOwnedPhoto, findOwnedService } from '../../../../utils/service-photos'

export default defineEventHandler(async (event) => {
  try {
    requireCsrfToken(event)
    const { church } = await getAuthenticatedChurch(event)
    await findOwnedService(getRouterParam(event, 'id'), church._id!)
    const photo = await findOwnedPhoto(getRouterParam(event, 'photoId'), church._id!)
    await del(photo.pathname, { access: 'private' })
    await (await servicePhotosCollection()).deleteOne({ _id: photo._id, churchId: church._id! })
    return apiSuccess({ deleted: true })
  } catch (error) {
    return apiError(event, error)
  }
})

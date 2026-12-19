import { getQuery } from 'h3'
import { servicePhotosCollection, servicesCollection } from '../database/collections'
import { apiError, apiSuccess } from '../utils/api-response'
import { getAuthenticatedChurch } from '../utils/auth'
import { serializeService, serviceFilter, validateServiceDate, validateServiceType } from '../utils/services'

export default defineEventHandler(async (event) => {
  try {
    const { church } = await getAuthenticatedChurch(event)
    const query = getQuery(event)
    const date = validateServiceDate(query.date)
    const type = validateServiceType(query.type)
    const service = await (await servicesCollection()).findOne(serviceFilter(church._id!, date, type))

    const photos = service?._id
      ? await (await servicePhotosCollection()).find({ churchId: church._id!, serviceId: service._id }).sort({ createdAt: 1 }).toArray()
      : []

    return apiSuccess({ service: service ? serializeService(service, photos) : null })
  } catch (error) {
    return apiError(event, error)
  }
})

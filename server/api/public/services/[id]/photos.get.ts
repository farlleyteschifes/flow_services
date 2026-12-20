import { ObjectId } from 'mongodb'
import { servicePhotosCollection, servicesCollection, churchesCollection } from '../../../../database/collections'
import { apiError, apiSuccess } from '../../../../utils/api-response'
import { notFound } from '../../../../utils/api-error'

export default defineEventHandler(async (event) => {
  try {
    const serviceId = event.context.params?.id
    if (!serviceId || !ObjectId.isValid(serviceId)) throw notFound('Galeria não encontrada.')

    const service = await (await servicesCollection()).findOne({ _id: new ObjectId(serviceId) })
    if (!service) throw notFound('Galeria não encontrada.')

    const photos = await (await servicePhotosCollection())
      .find({ serviceId: service._id })
      .sort({ createdAt: 1 })
      .toArray()
    if (!photos.length) throw notFound('Esta galeria ainda não possui fotos.')

    const church = await (await churchesCollection()).findOne({ _id: service.churchId })

    return apiSuccess({
      gallery: {
        churchName: church?.name ?? 'Igreja',
        date: service.dateKey,
        type: service.type,
        frequency: service.frequency,
        photos: photos.map((photo) => ({
          id: photo._id?.toHexString(),
          url: photo.url,
          contentType: photo.contentType,
          createdAt: photo.createdAt
        }))
      }
    })
  } catch (error) {
    return apiError(event, error)
  }
})

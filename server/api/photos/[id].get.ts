import { get } from '@vercel/blob'
import { getRouterParam, setResponseHeader, setResponseStatus } from 'h3'
import { apiError } from '../../utils/api-response'
import { getAuthenticatedChurch } from '../../utils/auth'
import { findOwnedPhoto } from '../../utils/service-photos'

export default defineEventHandler(async (event) => {
  try {
    const { church } = await getAuthenticatedChurch(event)
    const photo = await findOwnedPhoto(getRouterParam(event, 'id'), church._id!)
    const blob = await get(photo.pathname, { access: 'private' })
    if (!blob) {
      setResponseStatus(event, 404)
      return null
    }
    setResponseHeader(event, 'content-type', photo.contentType)
    setResponseHeader(event, 'cache-control', 'private, max-age=3600')
    return blob.stream
  } catch (error) {
    return apiError(event, error)
  }
})

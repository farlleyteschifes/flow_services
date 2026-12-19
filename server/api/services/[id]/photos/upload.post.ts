import { handleUpload, type HandleUploadBody } from '@vercel/blob/client'
import { getHeaders, getRouterParam, readBody } from 'h3'
import { apiError } from '../../../../utils/api-response'
import { getAuthenticatedChurch } from '../../../../utils/auth'
import { findOwnedService, photoPrefix, PHOTO_CONTENT_TYPES } from '../../../../utils/service-photos'

export default defineEventHandler(async (event) => {
  try {
    const { church } = await getAuthenticatedChurch(event)
    const service = await findOwnedService(getRouterParam(event, 'id'), church._id!)
    const body = await readBody<HandleUploadBody>(event)
    const request = new Request(getRequestURL(event), {
      method: 'POST',
      headers: getHeaders(event) as HeadersInit
    })
    const prefix = photoPrefix(church, service)

    const response = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!pathname.startsWith(prefix)) throw new Error('Caminho de upload não autorizado.')
        return {
          access: 'private',
          addRandomSuffix: true,
          allowedContentTypes: [...PHOTO_CONTENT_TYPES],
          maximumSizeInBytes: 15 * 1024 * 1024
        }
      }
    })

    return response
  } catch (error) {
    return apiError(event, error)
  }
})

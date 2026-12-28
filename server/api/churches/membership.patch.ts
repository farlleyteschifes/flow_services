import { readBody } from 'h3'
import { churchesCollection } from '../../database/collections'
import { apiError, apiSuccess } from '../../utils/api-response'
import { getAuthenticatedChurch, requireCsrfToken } from '../../utils/auth'
import { validateReportMemberCount } from '../../utils/reports'

type MembershipBody = { adults?: unknown; children?: unknown }

export default defineEventHandler(async (event) => {
  try {
    const { church } = await getAuthenticatedChurch(event)
    requireCsrfToken(event)
    const body = await readBody<MembershipBody>(event)
    const adults = validateReportMemberCount(body?.adults, 'adultos')
    const children = validateReportMemberCount(body?.children, 'crianças')

    await (await churchesCollection()).updateOne(
      { _id: church._id },
      { $set: { memberCounts: { adults, children }, updatedAt: new Date() } }
    )

    return apiSuccess({ memberCounts: { adults, children } })
  } catch (error) {
    return apiError(event, error)
  }
})

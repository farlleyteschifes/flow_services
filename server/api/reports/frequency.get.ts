import { getQuery } from 'h3'
import { servicesCollection } from '../../database/collections'
import { apiError, apiSuccess } from '../../utils/api-response'
import { getAuthenticatedChurch } from '../../utils/auth'
import { buildFrequencyReport, validateReportMonth } from '../../utils/reports'

export default defineEventHandler(async (event) => {
  try {
    const { church } = await getAuthenticatedChurch(event)
    const query = getQuery(event)
    const month = validateReportMonth(query.month)
    const services = await (await servicesCollection()).find({
      churchId: church._id!,
      dateKey: { $gte: month.start, $lte: month.end }
    }).sort({ dateKey: 1 }).toArray()

    return apiSuccess({
      report: buildFrequencyReport(services, month, church.memberCounts ?? { adults: 0, children: 0 }),
      memberCounts: church.memberCounts ?? { adults: 0, children: 0 }
    })
  } catch (error) {
    return apiError(event, error)
  }
})

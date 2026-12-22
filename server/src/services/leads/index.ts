import { env } from '../../config/env.js'
import { Event, getSettings, Lead, Service } from '../../models/index.js'
import { formatDay, karachiDay } from '../../utils/dates.js'
import { notifyOwner, telegram } from '../mail/index.js'
import { activePackages, estimate, recommendAddOns } from '../quote/index.js'
import { HOT_LEAD, scoreLead } from './score.js'

/** Saves an enquiry with its score, admin-only estimate and add-on ideas, then alerts the studio. */
export async function createLead(input: Record<string, any>) {
  const service = input.serviceSlug ? await Service.findOne({ slug: input.serviceSlug }).lean() : null
  const visitDays = input.sessionId
    ? new Set((await Event.find({ sessionId: input.sessionId }).select('createdAt').limit(500).lean()).map((e) => karachiDay(e.createdAt)))
    : new Set<string>()
  const { score, factors } = scoreLead({ ...input, visits: visitDays.size, margin: service?.margin })

  const scope = { ...input, deliverables: input.brief?.deliverables, text: `${input.message ?? ''} ${input.brief?.rawInput ?? ''}` }
  const packages = await activePackages()
  const priced = new Map(recommendAddOns(packages, scope).map((a) => [a.name, a]))
  const chosen: string[] = (input.addOnNames ?? []).filter((name: string) => packages.some((p) => p.addOns.some((a) => a.name === name)))
  const recommendedAddOns = chosen.length
    ? chosen.map((name) => {
        const addOn = packages.flatMap((p) => p.addOns).find((a) => a.name === name)!
        return { name, pricePKR: addOn.pricePKR, reason: 'Chosen by the client on the form' }
      })
    : [...priced.values()]

  const lead = await Lead.create({
    ...input, score, scoreFactors: factors, recommendedAddOns,
    estimate: (await estimate({ ...scope, addOnNames: chosen })) ?? undefined,
  })

  const hot = score >= HOT_LEAD
  const settings = await getSettings()
  void Promise.all([
    notifyOwner({
      template: 'new-lead', replyTo: lead.email,
      subject: `${hot ? 'Hot lead' : 'New lead'}: ${lead.name}${service ? `, ${service.name}` : ''}`,
      heading: hot ? 'A strong lead just came in' : 'New enquiry',
      body: [lead.message || lead.brief?.objective || 'No message was left.'],
      rows: [
        ['Name', lead.name], ['Company', lead.company], ['Email', lead.email], ['Phone', lead.phone], ['Service', service?.name],
        ['Budget', lead.budgetRange], ['Shoot date', lead.shootDate ? formatDay(lead.shootDate) : null], ['Add-ons', chosen.join(', ')],
        ['Score', `${score}/100`],
      ],
      action: { label: 'Open in admin', url: `${env.CLIENT_URL[0]}/admin/leads?open=${lead._id}` },
    }),
    telegram(`${hot ? 'HOT LEAD' : 'New lead'} for ${settings.brandName ?? 'SBN Visuals'}: ${lead.name}, ${service?.name ?? 'no service picked'}, score ${score}/100`),
  ]).catch((e) => console.error('[lead] alert failed', e))
  return lead
}

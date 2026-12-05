/* global __dirname */
const fs = require('node:fs')
const path = require('node:path')
const yaml = require('../../mentalbridge/node_modules/js-yaml')

const root = path.resolve(
  __dirname,
  '../../..',
  '../backend/mentalbridge-latest-dev/contracts/openapi',
)
const sources = {
  consultation: [
    'consultation-service-v1.yaml',
    [
      'ServicePlanCatalogue',
      'OwnSubscription',
      'SubscriptionCancellation',
      'PlanPayment',
      'PlanPaymentHistory',
      'SpecialistEarnings',
      'PayoutDestination',
      'SavePayoutDestination',
      'CreateSpecialistPayout',
      'PayoutBankList',
      'SpecialistCredentialDocument',
      'CredentialDocumentLink',
      'CredentialBadgeRequest',
      'ProfileAmendment',
      'ProfileAmendmentDetail',
    ],
  ],
  care: [
    'care-service-v1.yaml',
    [
      'AiContextProcessingDisclosure',
      'AiContextConsentDecisionRequest',
      'ConsentCollection',
      'ConsentDecision',
      'VoiceDisclosure',
      'VoiceConsent',
      'VoiceConsentCommand',
      'ReplaceSupportPlanOccurrenceEngagementRequest',
      'AssessmentHistoryPage',
      'AssessmentProgress',
      'ReassessmentSummaryHistoryPage',
      'SupportPlanV3',
    ],
  ],
  guide: [
    'care-support-guide-v1.yaml',
    ['SupportGuideHistory', 'SupportGuide'],
  ],
  journal: [
    'journal-ai-service-v1.yaml',
    [
      'AiConversation',
      'AiConversationTitle',
      'AiConversationContextInput',
      'RenameAiConversationTitleRequest',
      'VoiceEligibility',
      'VoiceSession',
      'VoiceConnection',
      'VoiceContextHandoff',
      'VoiceContextHandoffCommand',
      'VoiceStartCommand',
    ],
  ],
}
const definitions = {}
for (const [service, [file, roots]] of Object.entries(sources)) {
  const document = yaml.load(fs.readFileSync(path.join(root, file), 'utf8'))
  function add(name) {
    const key = `${service}_${name}`
    if (definitions[key]) return
    if (!document.components.schemas[name])
      throw new Error(`Missing schema ${key}`)
    definitions[key] = {}
    function visit(value) {
      if (Array.isArray(value)) return value.map(visit)
      if (!value || typeof value !== 'object') return value
      return Object.fromEntries(
        Object.entries(value)
          .filter(
            ([key]) =>
              !['example', 'examples', 'xml', 'discriminator'].includes(key) &&
              !key.startsWith('x-'),
          )
          .map(([key, item]) => {
            if (key === '$ref') {
              const prefix = '#/components/schemas/'
              if (!item.startsWith(prefix))
                throw new Error(`Unsupported reference ${item}`)
              const dependency = item.slice(prefix.length)
              add(dependency)
              return [key, `#/$defs/${service}_${dependency}`]
            }
            return [key, visit(item)]
          }),
      )
    }
    definitions[key] = visit(document.components.schemas[name])
  }
  roots.forEach(add)
}
const destination = path.resolve(
  __dirname,
  '../src/parity/contracts.generated.json',
)
fs.mkdirSync(path.dirname(destination), { recursive: true })
fs.writeFileSync(
  destination,
  JSON.stringify(
    {
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      $id: 'mentalbridge-mobile-parity',
      $defs: definitions,
    },
    null,
    2,
  ) + '\n',
)
process.stdout.write(
  `Generated ${Object.keys(definitions).length} owner schemas\n`,
)

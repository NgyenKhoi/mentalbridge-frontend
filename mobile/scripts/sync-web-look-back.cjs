/* global __dirname */
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '../../mentalbridge/features')
const out = path.resolve(__dirname, '../src/look-back')
fs.mkdirSync(out, { recursive: true })
const files = {
  'look-back-model': 'look-back/look-back-model.ts',
  'look-back-chapters': 'look-back/look-back-chapters.ts',
  'reassessment-review-model':
    'assessment/components/reassessment-review-model.ts',
}
for (const [name, file] of Object.entries(files)) {
  let text = fs.readFileSync(path.join(root, file), 'utf8')
  text = text
    .replace(
      /from ['"](?:@\/features\/(?:analytics\/api\/activity-dashboard-contract|assessment\/api\/care-contract|support-plan\/api\/support-plan-contract)|@\/lib\/companion\/companion-contract|\.\.\/api\/care-contract)['"]/g,
      "from './look-back-contract'",
    )
    .replace(
      "from '@/features/assessment/components/reassessment-review-model'",
      "from './reassessment-review-model.generated'",
    )
    .replace(
      /from '\.\/(look-back-model|look-back-chapters)'/g,
      "from './$1.generated'",
    )
  text = text
    .replaceAll('daily[0].localDate', 'daily[0]!.localDate')
    .replaceAll('chapters[0].screening', 'chapters[0]!.screening')
    .replaceAll('days[0].localDate', 'days[0]!.localDate')
    .replaceAll(
      "helpRank[b.helpfulness ?? '']",
      "helpRank[b.helpfulness ?? '']!",
    )
    .replaceAll(
      "helpRank[a.helpfulness ?? '']",
      "helpRank[a.helpfulness ?? '']!",
    )
  const imports = new Set()
  text = text.replace(
    /import type \{([^}]+)\} from '\.\/look-back-contract'\s*/g,
    (_match, names) => {
      names
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
        .forEach((x) => imports.add(x))
      return ''
    },
  )
  text =
    'import type { ' +
    [...imports].join(', ') +
    " } from './look-back-contract'\n" +
    text
  text = text.replace(
    /ReadonlyArray<\s*(Readonly<\{[\s\S]*?\}>)[\s]*>/g,
    'readonly $1[]',
  )
  fs.writeFileSync(
    path.join(out, name + '.generated.ts'),
    '// Generated from web feature models by scripts/sync-web-look-back.cjs.\n' +
      text,
  )
}

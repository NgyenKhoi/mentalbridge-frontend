import * as Linking from 'expo-linking'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { Text } from '@/components/Text'
import { CRISIS_SUPPORT_CONTENT } from '@/crisis-support/crisis-support-content'
import { Action, Card, FeatureScreen, Field, Loading, Note } from '@/parity/feature-ui'
import { useOwnerClient } from '@/parity/use-owner-client'
import { colors, radii, spacing } from '@/theme/tokens'

import { createAssessmentApi } from '@/assessment/assessment-api'
import type {
  SafetyDirectoryLookupRequest,
  SafetyDirectoryResponse,
} from '@/assessment/assessment-contract'

const PROVINCES = [
  ['01', 'Hà Nội'],
  ['48', 'Đà Nẵng'],
  ['79', 'TP. Hồ Chí Minh'],
] as const

type TypeFilter = 'ALL' | 'FACILITY' | 'HOTLINE'

function compactPhone(phone: string) {
  return phone.replace(/\s+/g, '')
}

function entryArea(entry: SafetyDirectoryResponse['entries'][number]) {
  const places = entry.coverage.flatMap((coverage) =>
    [
      (coverage as Record<string, unknown>).provinceName,
      (coverage as Record<string, unknown>).districtName,
    ].filter(
      (value): value is string => typeof value === 'string' && value.length > 0,
    ),
  )
  return [entry.type === 'FACILITY' ? 'Cơ sở' : 'Đường dây', ...places]
    .join(' · ')
}

export default function SafetyDirectoryScreen() {
  const params = useLocalSearchParams<{ trigger?: string }>()
  const client = useOwnerClient()
  const [api] = useState(() => createAssessmentApi(client))
  const [provinceCode, setProvinceCode] = useState('')
  const [manualLocation, setManualLocation] = useState('')
  const [result, setResult] = useState<SafetyDirectoryResponse | null>(null)
  const [lastRequest, setLastRequest] = useState<SafetyDirectoryLookupRequest | null>(null)
  const [filter, setFilter] = useState<TypeFilter>('ALL')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const trigger = params.trigger === 'POSITIVE_ITEM_9' ? 'POSITIVE_ITEM_9' : 'HELP_NOW'

  async function lookup(request?: SafetyDirectoryLookupRequest) {
    const nextRequest = request ?? (provinceCode
      ? { trigger, provinceCode }
      : { trigger, manualLocation: manualLocation.trim() })
    if (!nextRequest.provinceCode && !nextRequest.manualLocation) return
    setLoading(true)
    setError(false)
    setResult(null)
    setFilter('ALL')
    setLastRequest(nextRequest)
    try {
      if (api.lookupSafetyDirectoryRequest) {
        setResult(await api.lookupSafetyDirectoryRequest(nextRequest))
      } else if (nextRequest.manualLocation) {
        setResult(
          await api.lookupSafetyDirectory(trigger, nextRequest.manualLocation),
        )
      } else {
        throw new Error('Safety directory request is unavailable')
      }
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }

  const entries = result?.entries ?? []
  const shown = filter === 'ALL' ? entries : entries.filter((entry) => entry.type === filter)
  const hasBothTypes = new Set(entries.map((entry) => entry.type)).size > 1

  return (
    <FeatureScreen
      title="Danh bạ hỗ trợ"
      description="Tìm cơ sở và đường dây đã được rà soát theo tỉnh, thành phố hoặc khu vực."
    >
      <Card title="Đường dây toàn quốc">
        <View style={styles.stack}>
          {CRISIS_SUPPORT_CONTENT.contacts.map((contact) => (
            <View key={contact.id} style={styles.hotline}>
              <View style={styles.hotlineCopy}>
                <Text style={styles.name}>{contact.name}</Text>
                <Text style={styles.phone}>{contact.phone}</Text>
                {contact.availability ? <Text style={styles.meta}>{contact.availability}</Text> : null}
              </View>
              <Action
                label="Gọi"
                onPress={() => void Linking.openURL(`tel:${compactPhone(contact.phone)}`)}
              />
            </View>
          ))}
        </View>
      </Card>

      <Card title="Khu vực của bạn">
        <View style={styles.chips} accessibilityRole="radiogroup">
          {PROVINCES.map(([code, name]) => (
            <Action
              key={code}
              label={name}
              quiet={provinceCode !== code}
              onPress={() => {
                setProvinceCode(code)
                setManualLocation('')
              }}
            />
          ))}
        </View>
        <Field
          label="Hoặc nhập khu vực"
          value={manualLocation}
          maxLength={120}
          placeholder="Ví dụ: Đà Nẵng"
          onChangeText={(value) => {
            setManualLocation(value)
            if (value) setProvinceCode('')
          }}
        />
        <Action
          label={loading ? 'Đang tra cứu…' : 'Tra cứu'}
          disabled={loading || (!provinceCode && !manualLocation.trim())}
          onPress={() => void lookup()}
        />
      </Card>

      {loading && <Loading />}
      {error && (
        <Card title="Chưa tra cứu được lúc này">
          <Note>Danh sách chưa tải được. Bạn vẫn có thể gọi các số khẩn cấp ở trên.</Note>
          {lastRequest && <Action label="Thử lại" onPress={() => void lookup(lastRequest)} />}
        </Card>
      )}
      {!loading && result?.state === 'INVALID_AREA' && (
        <Card title="Chưa xác định được khu vực">
          <Note>Hãy chọn tỉnh/thành phố trong danh sách hoặc nhập lại tên khu vực.</Note>
        </Card>
      )}
      {!loading && result?.state === 'EMPTY' && (
        <Card title="Chưa có kết quả phù hợp">
          <Note>{result.safetyGuidance} Bạn vẫn có thể gọi các đường dây toàn quốc ở trên.</Note>
        </Card>
      )}
      {!loading && result?.state === 'UNAVAILABLE' && (
        <Card title="Danh bạ tạm thời chưa khả dụng">
          <Note>{result.safetyGuidance} Bạn vẫn có thể gọi các đường dây toàn quốc ở trên.</Note>
          {lastRequest && <Action label="Thử lại" onPress={() => void lookup(lastRequest)} />}
        </Card>
      )}
      {!loading && result?.state === 'RESULTS' && (
        <Card title={`Nơi hỗ trợ · ${shown.length} kết quả`}>
          {hasBothTypes && (
            <View style={styles.chips} accessibilityRole="radiogroup">
              {(['ALL', 'FACILITY', 'HOTLINE'] as const).map((value) => (
                <Action
                  key={value}
                  label={value === 'ALL' ? 'Tất cả' : value === 'FACILITY' ? 'Cơ sở' : 'Đường dây'}
                  quiet={filter !== value}
                  onPress={() => setFilter(value)}
                />
              ))}
            </View>
          )}
          {shown.length === 0 ? (
            <Note>Không có kết quả thuộc loại này trong khu vực. Hãy xem tất cả loại.</Note>
          ) : (
            <View style={styles.stack}>
              {shown.map((entry) => (
                <View key={entry.directoryEntryId} style={styles.entry}>
                  <Text accessibilityRole="header" style={styles.name}>{entry.name}</Text>
                  <Text style={styles.meta}>{entryArea(entry)}</Text>
                  {entry.address ? <Text style={styles.meta}>{entry.address}</Text> : null}
                  <View style={styles.entryFooter}>
                    <Text selectable style={styles.phone}>{entry.phone}</Text>
                    <Action
                      label="Gọi"
                      onPress={() => void Linking.openURL(`tel:${compactPhone(entry.phone)}`)}
                    />
                  </View>
                  <Text style={styles.meta}>{entry.sourceName}</Text>
                </View>
              ))}
            </View>
          )}
          <Text style={styles.meta}>{result.safetyGuidance} {result.limitation}</Text>
        </Card>
      )}
    </FeatureScreen>
  )
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  hotline: {
    alignItems: 'center',
    borderBottomColor: colors.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
  },
  hotlineCopy: { flex: 1, gap: spacing.xs },
  name: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  phone: { color: colors.tealDeep, fontSize: 16, fontWeight: '700' },
  meta: { color: colors.inkSoft, fontSize: 13, lineHeight: 19 },
  entry: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: radii.control,
    gap: spacing.xs,
    padding: spacing.md,
  },
  entryFooter: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
})

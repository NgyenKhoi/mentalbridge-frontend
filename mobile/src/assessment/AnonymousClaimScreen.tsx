import { router } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'

import { PrimaryButton } from '@/components/PrimaryButton'
import { Screen } from '@/components/Screen'
import { Text } from '@/components/Text'
import { Pressable } from '@/mam/Pressable'

import type { AnonymousClaimApi } from './anonymous-claim-api'
import { clearPendingAnonymousClaim, readPendingAnonymousClaim } from './anonymous-claim-store'

export function AnonymousClaimScreen({ api }: Readonly<{ api: AnonymousClaimApi }>) {
  const [state, setState] = useState<'loading' | 'ready' | 'claimed' | 'profile' | 'expired' | 'error'>('loading')
  const [message, setMessage] = useState('')

  const claim = useCallback(async () => {
    const pending = await readPendingAnonymousClaim()
    if (!pending) {
      setState('expired')
      return
    }
    setState('loading')
    try {
      const result = await api.claim(pending.sessionId, pending.sessionToken)
      if (result.status === 'PROFILE_REQUIRED') setState('profile')
      else {
        await clearPendingAnonymousClaim()
        setState('claimed')
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Không thể nhận kết quả. Vui lòng thử lại.')
      setState('error')
    }
  }, [api])

  useEffect(() => {
    const timer = setTimeout(() => void claim(), 0)
    return () => clearTimeout(timer)
  }, [claim])

  return (
    <Screen>
      <Text accessibilityRole="header" style={{ fontSize: 28, fontWeight: '700' }}>
        Nhận kết quả sàng lọc
      </Text>
      {state === 'loading' && <Text>Đang kiểm tra phiên nhận kết quả…</Text>}
      {state === 'claimed' && <Text accessibilityLiveRegion="polite">Đã nhận kết quả. Bạn có thể xem trong lịch sử sàng lọc.</Text>}
      {state === 'profile' && (
        <>
          <Text>Cần hoàn tất hồ sơ trước khi lưu kết quả. Phiên được giữ tối đa 2 giờ.</Text>
          <PrimaryButton label="Mở hồ sơ" onPress={() => router.push('/(user)/profile')} />
          <Pressable accessibilityRole="button" onPress={() => void claim()}>
            <Text>Đã hoàn tất hồ sơ, thử lại</Text>
          </Pressable>
        </>
      )}
      {state === 'expired' && <Text accessibilityRole="alert">Mã nhận đã hết hạn. Bạn cần làm lại bài sàng lọc.</Text>}
      {state === 'error' && (
        <>
          <Text accessibilityRole="alert">{message}</Text>
          <PrimaryButton label="Thử lại" onPress={() => void claim()} />
        </>
      )}
      <PrimaryButton label="Về trang sàng lọc" onPress={() => router.replace('/(user)/assessment')} />
    </Screen>
  )
}

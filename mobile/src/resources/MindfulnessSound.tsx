import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { useEvent } from 'expo'
import { useFocusEffect } from 'expo-router'
import { useVideoPlayer } from 'expo-video'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, StyleSheet, View } from 'react-native'
import { Text } from '@/components/Text'
import { Pressable } from '@/mam/Pressable'

import { colors, radii, spacing } from '@/theme/tokens'

const meditationAudio = require('../../assets/resource-media/nhac-thien-12p.mp3')

export function MindfulnessSound({
  suspended,
}: Readonly<{ suspended: boolean }>) {
  const player = useVideoPlayer(null, (sound) => {
    sound.loop = true
    sound.volume = 0.65
    sound.audioMixingMode = 'mixWithOthers'
    sound.staysActiveInBackground = false
  })
  const { isPlaying } = useEvent(player, 'playingChange', {
    isPlaying: player.playing,
  })
  const { status } = useEvent(player, 'statusChange', { status: player.status })
  const [volume, setVolume] = useState(65)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const loaded = useRef(false)
  const foreground = useRef(false)
  const alive = useRef(true)
  const loadingLock = useRef(false)
  const playbackAllowed = useRef(!suspended)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  useFocusEffect(
    useCallback(() => {
      foreground.current = true
      const listener = AppState.addEventListener('change', (next) => {
        foreground.current = next === 'active'
        if (next !== 'active') player.pause()
      })
      return () => {
        foreground.current = false
        listener.remove()
        // useVideoPlayer owns release; do not access it after native teardown.
        try {
          player.pause()
        } catch {
          // The hook may already have released the native player on unmount.
        }
      }
    }, [player]),
  )
  useEffect(() => {
    // VideoPlayer is a native SharedObject with SDK-defined mutable properties.
    // eslint-disable-next-line react-hooks/immutability
    player.volume = volume / 100
  }, [player, volume])
  useEffect(() => {
    playbackAllowed.current = !suspended
    if (suspended) player.pause()
  }, [player, suspended])

  async function toggle() {
    if (loadingLock.current || suspended) return
    if (isPlaying) {
      player.pause()
      return
    }
    loadingLock.current = true
    setLoading(true)
    setFailed(false)
    try {
      if (!loaded.current || status === 'error') {
        await player.replaceAsync(meditationAudio)
        loaded.current = true
      }
      if (alive.current && foreground.current && playbackAllowed.current)
        player.play()
    } catch {
      if (alive.current) setFailed(true)
    } finally {
      loadingLock.current = false
      if (alive.current) setLoading(false)
    }
  }
  const adjust = (delta: number) =>
    setVolume((value) => Math.max(0, Math.min(100, value + delta)))
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.icon}>
          <MaterialCommunityIcons
            name="headphones"
            size={22}
            color={colors.tealDeep}
            accessible={false}
          />
        </View>
        <View style={styles.grow}>
          <Text style={styles.title}>Nhạc thiền</Text>
          <Text style={styles.caption}>
            {isPlaying ? 'Đang phát' : 'Âm thanh tùy chọn'}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? 'Tắt nhạc thiền' : 'Bật nhạc thiền'}
          accessibilityState={{
            selected: isPlaying,
            disabled: loading || suspended,
          }}
          disabled={loading || suspended}
          onPress={() => void toggle()}
          style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
        >
          <Text style={styles.toggleLabel}>
            {loading ? 'Đang tải…' : isPlaying ? 'Tắt' : 'Bật'}
          </Text>
        </Pressable>
      </View>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Giảm âm lượng nhạc thiền"
          disabled={volume === 0}
          onPress={() => adjust(-10)}
          style={({ pressed }) => [
            styles.volumeButton,
            pressed && styles.pressed,
          ]}
        >
          <MaterialCommunityIcons
            name="volume-low"
            size={21}
            color={colors.tealDeep}
            accessible={false}
          />
        </Pressable>
        <View
          style={styles.grow}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Âm lượng nhạc thiền"
          accessibilityValue={{
            min: 0,
            max: 100,
            now: volume,
            text: `${volume}%`,
          }}
          accessibilityActions={[
            { name: 'increment', label: 'Tăng âm lượng' },
            { name: 'decrement', label: 'Giảm âm lượng' },
          ]}
          onAccessibilityAction={(event) =>
            adjust(event.nativeEvent.actionName === 'increment' ? 10 : -10)
          }
        >
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${volume}%` }]} />
          </View>
        </View>
        <Text style={styles.percent}>{volume}%</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tăng âm lượng nhạc thiền"
          disabled={volume === 100}
          onPress={() => adjust(10)}
          style={({ pressed }) => [
            styles.volumeButton,
            pressed && styles.pressed,
          ]}
        >
          <MaterialCommunityIcons
            name="volume-high"
            size={21}
            color={colors.tealDeep}
            accessible={false}
          />
        </Pressable>
      </View>
      {failed || status === 'error' ? (
        <Text accessibilityRole="alert" style={styles.error}>
          Chưa phát được nhạc. Chạm Bật để thử lại; bạn vẫn có thể tập không cần
          âm thanh.
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#F1F5FA',
    borderRadius: radii.panel,
    padding: spacing.md,
    gap: spacing.xs,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  grow: { flex: 1, minWidth: 0 },
  icon: {
    width: 40,
    height: 40,
    backgroundColor: colors.white,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  caption: { color: colors.inkSoft, fontSize: 12, marginTop: 2 },
  toggle: {
    minWidth: 72,
    minHeight: 48,
    borderRadius: 24,
    backgroundColor: colors.tealDeep,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
  },
  toggleLabel: { color: colors.white, fontSize: 13, fontWeight: '600' },
  volumeButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: { height: 4, borderRadius: 4, backgroundColor: colors.tealPale },
  fill: { height: 4, borderRadius: 4, backgroundColor: colors.tealDeep },
  percent: {
    fontSize: 12,
    color: colors.inkSoft,
    minWidth: 34,
    textAlign: 'right',
  },
  pressed: { opacity: 0.65 },
  error: { color: '#B3402F', fontSize: 13, lineHeight: 20 },
})

import { PermissionsAndroid, Platform } from 'react-native'
import { createLocalTracks } from 'livekit-client'

// Request iOS permission before reserving a session: its system dialog makes
// the app inactive. No track is published, and the temporary capture is stopped.
export async function requestMicrophone() {
  if (Platform.OS === 'android')
    return (
      (await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      )) === PermissionsAndroid.RESULTS.GRANTED
    )
  if (Platform.OS === 'ios') {
    try {
      const tracks = await createLocalTracks({ audio: true, video: false })
      tracks.forEach((track) => track.stop())
      return true
    } catch {
      return false
    }
  }
  return false
}

import { Redirect } from 'expo-router'

// Statistics moved into Nhìn lại (web has no separate statistics page); old links keep working.
export default function AnalyticsPage() {
  return <Redirect href="/(user)/look-back" />
}

const {
  withAndroidManifest,
  withGradleProperties,
} = require('expo/config-plugins')

module.exports = (config) => {
  config = withAndroidManifest(config, (result) => {
    const application = result.modResults.manifest.application[0].$
    // Local HTTP is confined to the separately installed development app.
    application['android:usesCleartextTraffic'] = 'true'
    delete application['android:networkSecurityConfig']
    return result
  })
  return withGradleProperties(config, (result) => {
    // ARM development APKs must also load under emulator ARM translation.
    // Extract libraries rather than relying on direct-APK ABI lookup.
    const key = 'expo.useLegacyPackaging'
    result.modResults = result.modResults.filter((item) => item.key !== key)
    result.modResults.push({ type: 'property', key, value: 'true' })
    return result
  })
}

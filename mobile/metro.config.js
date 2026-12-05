// Metro bundler config. Sentry's version of Expo's default config adds Debug IDs to bundles and source maps,
// so crash reports point at the real TypeScript lines. See docs/MONITORING.md.
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

module.exports = getSentryExpoConfig(__dirname);

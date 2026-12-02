const { withAndroidManifest } = require('expo/config-plugins');

const PERMISSIONS_TO_REMOVE = [
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
];

/**
 * Removes unnecessary template/dev permissions from AndroidManifest.xml
 * so Google Play Store reviews only see permissions actually used by the app.
 */
module.exports = function withPlayStoreManifestCleanup(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.$ = manifest.$ || {};
    manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';

    const existing = Array.isArray(manifest['uses-permission'])
      ? manifest['uses-permission']
      : [];

    const filtered = existing.filter(
      (entry) => !PERMISSIONS_TO_REMOVE.includes(entry?.$?.['android:name']),
    );

    for (const permission of PERMISSIONS_TO_REMOVE) {
      filtered.push({
        $: {
          'android:name': permission,
          'tools:node': 'remove',
        },
      });
    }

    manifest['uses-permission'] = filtered;
    return cfg;
  });
};

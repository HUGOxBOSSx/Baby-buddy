const { withAppBuildGradle } = require('expo/config-plugins');

const RELEASE_SIGNING_BLOCK = `        release {
            if (findProperty('BBMX_UPLOAD_STORE_FILE')) {
                storeFile file(findProperty('BBMX_UPLOAD_STORE_FILE'))
                storePassword findProperty('BBMX_UPLOAD_STORE_PASSWORD')
                keyAlias findProperty('BBMX_UPLOAD_KEY_ALIAS')
                keyPassword findProperty('BBMX_UPLOAD_KEY_PASSWORD')
            }
        }`;

/**
 * Adds a conditional signingConfigs.release block driven by BBMX_UPLOAD_* Gradle properties
 * and uses it for buildTypes.release when provided.
 */
module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      return cfg;
    }

    let contents = cfg.modResults.contents;

    if (!contents.includes("findProperty('BBMX_UPLOAD_STORE_FILE')")) {
      contents = contents.replace(
        /(signingConfigs\s*\{\s*debug\s*\{[\s\S]*?\n\s*\})/m,
        `$1\n${RELEASE_SIGNING_BLOCK}`,
      );
    }

    contents = contents.replace(
      /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/m,
      "$1signingConfig findProperty('BBMX_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug",
    );

    cfg.modResults.contents = contents;
    return cfg;
  });
};

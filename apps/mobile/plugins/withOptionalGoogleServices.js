const {
  withAppBuildGradle,
  withProjectBuildGradle,
} = require('expo/config-plugins');

/**
 * Adds com.google.gms:google-services classpath and applies the plugin
 * conditionally only when android/app/google-services.json is present.
 */
module.exports = function withOptionalGoogleServices(config) {
  const withRoot = withProjectBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      return cfg;
    }
    const marker = 'com.google.gms:google-services';
    if (!cfg.modResults.contents.includes(marker)) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /dependencies\s*\{/,
        (match) =>
          `${match}\n        classpath('com.google.gms:google-services:4.4.2')`,
      );
    }
    return cfg;
  });

  return withAppBuildGradle(withRoot, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      return cfg;
    }
    const marker = 'apply plugin: "com.google.gms.google-services"';
    if (!cfg.modResults.contents.includes(marker)) {
      cfg.modResults.contents = `${cfg.modResults.contents}\n\nif (file("google-services.json").exists()) {\n    apply plugin: "com.google.gms.google-services"\n}\n`;
    }
    return cfg;
  });
};

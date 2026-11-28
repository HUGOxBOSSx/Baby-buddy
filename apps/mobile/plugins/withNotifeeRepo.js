const { withProjectBuildGradle } = require('expo/config-plugins');

/**
 * Ensures Gradle finds Notifee's bundled Android Maven repository in an npm-workspaces monorepo.
 */
module.exports = function withNotifeeRepo(config) {
  return withProjectBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      return cfg;
    }
    const marker = '@notifee/react-native/android/libs';
    if (cfg.modResults.contents.includes(marker)) {
      return cfg;
    }
    const mavenSnippet = `
        maven {
            url "$rootDir/../../../node_modules/@notifee/react-native/android/libs"
        }
        maven {
            url "$rootDir/../node_modules/@notifee/react-native/android/libs"
        }`;
    cfg.modResults.contents = cfg.modResults.contents.replace(
      /allprojects\s*\{\s*repositories\s*\{/,
      (match) => `${match}${mavenSnippet}`,
    );
    return cfg;
  });
};

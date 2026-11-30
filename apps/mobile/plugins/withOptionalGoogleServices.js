const {
  withAppBuildGradle,
  withMainApplication,
  withProjectBuildGradle,
} = require('expo/config-plugins');

const FIREBASE_MESSAGING_DEPENDENCY = 'com.google.firebase:firebase-messaging:25.0.1';

const FIREBASE_IMPORTS = `import android.util.Log
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.messaging.FirebaseMessaging`;

const FIREBASE_INIT_HELPERS = `
  private fun readStringRes(name: String): String? {
    val resId = resources.getIdentifier(name, "string", packageName)
    if (resId == 0) return null
    return resources.getString(resId).takeIf { it.isNotBlank() }
  }

  private fun ensureFirebaseInitialized() {
    try {
      if (FirebaseApp.getApps(this).isEmpty()) {
        val appId = readStringRes("google_app_id")
        val apiKey = readStringRes("google_api_key")
        if (appId == null || apiKey == null) {
          Log.w("BabyBuddyMX", "Firebase options are missing from generated resources")
          return
        }

        val builder = FirebaseOptions.Builder()
          .setApplicationId(appId)
          .setApiKey(apiKey)
        readStringRes("gcm_defaultSenderId")?.let { builder.setGcmSenderId(it) }
        readStringRes("project_id")?.let { builder.setProjectId(it) }
        readStringRes("google_storage_bucket")?.let { builder.setStorageBucket(it) }
        FirebaseApp.initializeApp(this, builder.build())
        Log.i("BabyBuddyMX", "FirebaseApp initialized from generated resources")
      }

      FirebaseMessaging.getInstance().isAutoInitEnabled = true
    } catch (t: Throwable) {
      Log.w("BabyBuddyMX", "ensureFirebaseInitialized failed: " + t.message, t)
    }
  }
`;

/**
 * Adds com.google.gms:google-services classpath, applies the plugin
 * conditionally when android/app/google-services.json is present, and
 * ensures FirebaseApp is initialized in MainApplication.onCreate.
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

  const withApp = withAppBuildGradle(withRoot, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      return cfg;
    }
    if (!cfg.modResults.contents.includes(FIREBASE_MESSAGING_DEPENDENCY)) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /dependencies\s*\{/,
        (match) => `${match}\n    implementation("${FIREBASE_MESSAGING_DEPENDENCY}")`,
      );
    }
    const marker = 'apply plugin: "com.google.gms.google-services"';
    if (!cfg.modResults.contents.includes(marker)) {
      cfg.modResults.contents = `${cfg.modResults.contents}\n\nif (file("google-services.json").exists()) {\n    apply plugin: "com.google.gms.google-services"\n}\n`;
    }
    return cfg;
  });

  return withMainApplication(withApp, (cfg) => {
    if (cfg.modResults.language !== 'kt') {
      return cfg;
    }
    let contents = cfg.modResults.contents;
    if (!contents.includes('ensureFirebaseInitialized()')) {
      contents = contents.replace(
        'super.onCreate()',
        'super.onCreate()\n    ensureFirebaseInitialized()',
      );
    }
    if (!contents.includes('import com.google.firebase.FirebaseApp')) {
      contents = contents.replace(
        'import android.app.Application',
        `import android.app.Application\n${FIREBASE_IMPORTS}`,
      );
    }
    if (!contents.includes('FirebaseOptions.Builder()')) {
      const helpersStart = contents.indexOf('  private fun readStringRes(');
      const lastBrace = contents.lastIndexOf('}');
      if (helpersStart !== -1 && lastBrace > helpersStart) {
        contents = `${contents.slice(0, helpersStart)}${FIREBASE_INIT_HELPERS.trim()}\n}`;
      } else if (!contents.includes('private fun ensureFirebaseInitialized()')) {
        if (lastBrace !== -1) {
          contents = `${contents.slice(0, lastBrace)}${FIREBASE_INIT_HELPERS}\n}`;
        }
      }
    }
    cfg.modResults.contents = contents;
    return cfg;
  });
};

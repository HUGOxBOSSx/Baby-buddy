const {
  withAppBuildGradle,
  withMainApplication,
  withProjectBuildGradle,
} = require('expo/config-plugins');

const FIREBASE_INIT_HELPERS = `
  private fun readStringRes(name: String): String? {
    val resId = resources.getIdentifier(name, "string", packageName)
    if (resId == 0) return null
    return resources.getString(resId).takeIf { it.isNotBlank() }
  }

  private fun ensureFirebaseInitialized() {
    try {
      val firebaseAppClass = Class.forName("com.google.firebase.FirebaseApp")
      val getApps = firebaseAppClass.getMethod("getApps", android.content.Context::class.java)
      val existing = getApps.invoke(null, this) as? List<*>
      if (!existing.isNullOrEmpty()) return

      val appId = readStringRes("google_app_id")
      val apiKey = readStringRes("google_api_key")
      if (appId == null || apiKey == null) {
        android.util.Log.w("BabyBuddyMX", "Firebase options are missing from generated resources")
        return
      }

      val senderId = readStringRes("gcm_defaultSenderId")
      val projectId = readStringRes("project_id")
      val storageBucket = readStringRes("google_storage_bucket")
      val builderClass = Class.forName("com.google.firebase.FirebaseOptions" + Char(36) + "Builder")
      val builder = builderClass.getDeclaredConstructor().newInstance()
      builderClass.getMethod("setApplicationId", String::class.java).invoke(builder, appId)
      builderClass.getMethod("setApiKey", String::class.java).invoke(builder, apiKey)
      if (senderId != null) {
        builderClass.getMethod("setGcmSenderId", String::class.java).invoke(builder, senderId)
      }
      if (projectId != null) {
        builderClass.getMethod("setProjectId", String::class.java).invoke(builder, projectId)
      }
      if (storageBucket != null) {
        builderClass.getMethod("setStorageBucket", String::class.java).invoke(builder, storageBucket)
      }
      val optionsClass = Class.forName("com.google.firebase.FirebaseOptions")
      val options = builderClass.getMethod("build").invoke(builder)
      firebaseAppClass
        .getMethod("initializeApp", android.content.Context::class.java, optionsClass)
        .invoke(null, this, options)
      android.util.Log.i("BabyBuddyMX", "FirebaseApp initialized from generated resources")
    } catch (t: Throwable) {
      android.util.Log.w("BabyBuddyMX", "ensureFirebaseInitialized failed: " + t.message, t)
    }
  }
`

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
    if (!contents.includes('private fun ensureFirebaseInitialized()')) {
      const lastBrace = contents.lastIndexOf('}');
      if (lastBrace !== -1) {
        contents = `${contents.slice(0, lastBrace)}${FIREBASE_INIT_HELPERS}\n}`;
      }
    }
    cfg.modResults.contents = contents;
    return cfg;
  });
};

plugins {
  alias(libs.plugins.android.application)
  alias(libs.plugins.kotlin.compose)
}

android {
  namespace = "com.koka.app"
  compileSdk { version = release(36) { minorApiLevel = 1 } }

  defaultConfig {
    applicationId = "com.koka.app"
    minSdk = 24
    targetSdk = 36
    // CI bumps this on every build so each new APK installs over the last one.
    versionCode = System.getenv("GITHUB_RUN_NUMBER")?.toIntOrNull() ?: 1
    // On a v* tag build (e.g. v1.2.0) the version name becomes 1.2.0; otherwise 1.0.
    versionName = System.getenv("GITHUB_REF_NAME")
      ?.takeIf { System.getenv("GITHUB_REF_TYPE") == "tag" }
      ?.removePrefix("v")
      ?: "1.0"
  }

  // Fixed key so every build (CI or local) is signed the same way and updates cleanly
  // over the installed app. Sideload only: the key is public in the repo, so do not
  // use it for the Play Store.
  signingConfigs {
    create("sideload") {
      storeFile = file("sideload.keystore")
      storePassword = "android"
      keyAlias = "koka"
      keyPassword = "android"
    }
  }

  buildTypes {
    release {
      signingConfig = signingConfigs.getByName("sideload")
      isCrunchPngs = false
      isMinifyEnabled = false
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
    }
  }
  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_11
    targetCompatibility = JavaVersion.VERSION_11
  }
  buildFeatures {
    compose = true
    buildConfig = true
  }
  dependenciesInfo {
    includeInApk = false
    includeInBundle = true
  }
}

dependencies {
  implementation(platform(libs.androidx.compose.bom))
  implementation(libs.androidx.activity.compose)
  implementation(libs.androidx.browser)
  implementation(libs.androidx.swiperefreshlayout)
  implementation(libs.androidx.webkit)
  implementation(libs.androidx.work.runtime.ktx)
  implementation(libs.androidx.compose.material.icons.core)
  implementation(libs.androidx.compose.material.icons.extended)
  implementation(libs.androidx.compose.material3)
  implementation(libs.androidx.compose.ui)
  implementation(libs.androidx.compose.ui.graphics)
  implementation(libs.androidx.compose.ui.tooling.preview)
  implementation(libs.androidx.core.ktx)
  implementation(libs.androidx.datastore.preferences)
  implementation(libs.androidx.lifecycle.runtime.compose)
  implementation(libs.androidx.lifecycle.runtime.ktx)
  implementation(libs.androidx.lifecycle.viewmodel.compose)
  implementation(libs.kotlinx.coroutines.android)
  implementation(libs.kotlinx.coroutines.core)
  debugImplementation(libs.androidx.compose.ui.tooling)
}

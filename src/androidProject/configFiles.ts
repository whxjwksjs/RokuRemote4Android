import type { ProjectFile } from '../utils/rokuEcp';

export const CONFIG_AND_MANIFEST_FILES: ProjectFile[] = [
  {
    path: 'settings.gradle.kts',
    group: 'Gradle & Root',
    language: 'gradle',
    description: 'Root Gradle settings and Maven repository configuration.',
    content: `pluginManagement {
    repositories {
        google {
            content {
                includeGroupByRegex("com\\\\.android.*")
                includeGroupByRegex("com\\\\.google.*")
                includeGroupByRegex("androidx.*")
            }
        }
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "RokuCompose"
include(":app")
`,
  },
  {
    path: 'build.gradle.kts',
    group: 'Gradle & Root',
    language: 'gradle',
    description: 'Top-level Gradle build script declaring plugins via version catalog.',
    content: `plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.kotlin.android) apply false
    alias(libs.plugins.kotlin.compose) apply false
    alias(libs.plugins.kotlin.serialization) apply false
}
`,
  },
  {
    path: 'gradle.properties',
    group: 'Gradle & Root',
    language: 'proguard',
    description: 'Gradle JVM memory, AndroidX, non-transitive R class, and Kotlin style flags required for CI and Android Studio.',
    content: `# Project-wide Gradle settings for RokuCompose
org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
android.nonTransitiveRClass=true
kotlin.code.style=official
`,
  },
  {
    path: '.github/workflows/build-android.yml',
    group: 'Gradle & Root',
    language: 'yaml',
    description: 'GitHub Actions CI workflow that builds an installable debug APK with JDK 17, Android SDK 35, and Gradle 8.9.',
    content: `name: Build Android APK

on:
  push:
    branches: [ main, master ]
  pull_request:
    branches: [ main, master ]
  workflow_dispatch:

permissions:
  contents: read

jobs:
  build:
    name: Build Debug APK
    runs-on: ubuntu-latest

    steps:
      - name: Check out repository
        uses: actions/checkout@v4

      - name: Set up JDK 17
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '17'

      - name: Set up Android SDK
        uses: android-actions/setup-android@v3

      - name: Install Android SDK 35 platform & build tools
        run: sdkmanager "platforms;android-35" "build-tools;35.0.0"

      - name: Set up Gradle 8.9
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.9'

      - name: Build Debug APK
        run: gradle assembleDebug --no-daemon --stacktrace

      - name: Upload Debug APK artifact
        uses: actions/upload-artifact@v4
        with:
          name: RokuCompose-debug-apk
          path: app/build/outputs/apk/debug/app-debug.apk
          if-no-files-found: error
          retention-days: 30
`,
  },
  {
    path: 'gradle/libs.versions.toml',
    group: 'Gradle & Root',
    language: 'toml',
    description: 'Version catalog for Kotlin 2.0, Compose BOM, Ktor Client, DataStore, and Coil.',
    content: `[versions]
agp = "8.7.3"
kotlin = "2.0.21"
coreKtx = "1.15.0"
lifecycle = "2.8.7"
activityCompose = "1.9.3"
composeBom = "2024.12.01"
ktor = "3.0.1"
coroutines = "1.9.0"
serializationJson = "1.7.3"
datastore = "1.1.1"
coil = "2.7.0"

[libraries]
androidx-core-ktx = { group = "androidx.core", name = "core-ktx", version.ref = "coreKtx" }
androidx-lifecycle-runtime-ktx = { group = "androidx.lifecycle", name = "lifecycle-runtime-ktx", version.ref = "lifecycle" }
androidx-lifecycle-runtime-compose = { group = "androidx.lifecycle", name = "lifecycle-runtime-compose", version.ref = "lifecycle" }
androidx-lifecycle-viewmodel-compose = { group = "androidx.lifecycle", name = "lifecycle-viewmodel-compose", version.ref = "lifecycle" }
androidx-activity-compose = { group = "androidx.activity", name = "activity-compose", version.ref = "activityCompose" }

androidx-compose-bom = { group = "androidx.compose", name = "compose-bom", version.ref = "composeBom" }
androidx-compose-ui = { group = "androidx.compose.ui", name = "ui" }
androidx-compose-ui-graphics = { group = "androidx.compose.ui", name = "ui-graphics" }
androidx-compose-ui-tooling = { group = "androidx.compose.ui", name = "ui-tooling" }
androidx-compose-ui-tooling-preview = { group = "androidx.compose.ui", name = "ui-tooling-preview" }
androidx-compose-material3 = { group = "androidx.compose.material3", name = "material3" }
androidx-compose-material-icons-extended = { group = "androidx.compose.material", name = "material-icons-extended" }

androidx-datastore-preferences = { group = "androidx.datastore", name = "datastore-preferences", version.ref = "datastore" }

ktor-client-core = { group = "io.ktor", name = "ktor-client-core", version.ref = "ktor" }
ktor-client-cio = { group = "io.ktor", name = "ktor-client-cio", version.ref = "ktor" }

kotlinx-coroutines-android = { group = "org.jetbrains.kotlinx", name = "kotlinx-coroutines-android", version.ref = "coroutines" }
kotlinx-serialization-json = { group = "org.jetbrains.kotlinx", name = "kotlinx-serialization-json", version.ref = "serializationJson" }

coil-compose = { group = "io.coil-kt", name = "coil-compose", version.ref = "coil" }

[plugins]
android-application = { id = "com.android.application", version.ref = "agp" }
kotlin-android = { id = "org.jetbrains.kotlin.android", version.ref = "kotlin" }
kotlin-compose = { id = "org.jetbrains.kotlin.plugin.compose", version.ref = "kotlin" }
kotlin-serialization = { id = "org.jetbrains.kotlin.plugin.serialization", version.ref = "kotlin" }
`,
  },
  {
    path: 'app/build.gradle.kts',
    group: 'Gradle & Root',
    language: 'gradle',
    description: 'App module Gradle config targeting SDK 35 with Compose, Ktor, DataStore, and Coil.',
    content: `plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

android {
    namespace = "com.rokucompose.remote"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.rokucompose.remote"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"

        vectorDrawables {
            useSupportLibrary = true
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.activity.compose)

    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material.icons.extended)
    debugImplementation(libs.androidx.compose.ui.tooling)

    implementation(libs.androidx.datastore.preferences)
    implementation(libs.ktor.client.core)
    implementation(libs.ktor.client.cio)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.coil.compose)
}
`,
  },
  {
    path: 'app/proguard-rules.pro',
    group: 'Gradle & Root',
    language: 'proguard',
    description: 'Keep rules for kotlinx.serialization models and Ktor CIO networking.',
    content: `-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.AnnotationsKt

-keepclassmembers class com.rokucompose.remote.data.model.** {
    *** Companion;
}
-keepclasseswithmembers class com.rokucompose.remote.data.model.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-dontwarn io.ktor.**
-dontwarn org.slf4j.**
`,
  },
  {
    path: 'app/src/main/AndroidManifest.xml',
    group: 'Manifest & Resources',
    language: 'xml',
    description: 'Network, Wi-Fi multicast, vibration permissions, and cleartext LAN security config.',
    content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.ACCESS_WIFI_STATE" />
    <uses-permission android:name="android.permission.CHANGE_WIFI_MULTICAST_STATE" />
    <uses-permission android:name="android.permission.VIBRATE" />

    <uses-feature
        android:name="android.hardware.wifi"
        android:required="false" />

    <application
        android:name=".RokuRemoteApplication"
        android:allowBackup="true"
        android:icon="@android:drawable/ic_menu_compass"
        android:label="@string/app_name"
        android:networkSecurityConfig="@xml/network_security_config"
        android:supportsRtl="true"
        android:theme="@style/Theme.RokuCompose">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:screenOrientation="portrait"
            android:windowSoftInputMode="adjustResize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

    </application>
</manifest>
`,
  },
  {
    path: 'app/src/main/res/xml/network_security_config.xml',
    group: 'Manifest & Resources',
    language: 'xml',
    description: 'Enables local cleartext HTTP for Roku ECP port 8060 with strict runtime RFC1918 guard.',
    content: `<?xml version="1.0" encoding="utf-8"?>
<!--
  Android's network_security_config <domain-config> only matches exact DNS hostnames or
  literal IPs — it does not support CIDR blocks (192.168.0.0/16, 10.0.0.0/8, 172.16.0.0/12).
  We permit cleartext HTTP at the base-config level so any LAN Roku IP works over port 8060,
  while RokuEcpClient.assertPrivateLanIp() strictly enforces RFC1918 private LAN addresses
  at runtime before every HTTP request is dispatched.
-->
<network-security-config>
    <base-config cleartextTrafficPermitted="true">
        <trust-anchors>
            <certificates src="system" />
        </trust-anchors>
    </base-config>

    <domain-config cleartextTrafficPermitted="true">
        <domain includeSubdomains="true">localhost</domain>
        <domain includeSubdomains="true">local</domain>
    </domain-config>
</network-security-config>
`,
  },
  {
    path: 'app/src/main/res/values/strings.xml',
    group: 'Manifest & Resources',
    language: 'xml',
    description: 'App display string resources.',
    content: `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">RokuCompose</string>
</resources>
`,
  },
  {
    path: 'app/src/main/res/values/themes.xml',
    group: 'Manifest & Resources',
    language: 'xml',
    description: 'Dark Material window theme preventing white launch flash.',
    content: `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.RokuCompose" parent="android:Theme.Material.NoActionBar">
        <item name="android:windowBackground">#0A0B0F</item>
        <item name="android:statusBarColor">@android:color/transparent</item>
        <item name="android:navigationBarColor">@android:color/transparent</item>
    </style>
</resources>
`,
  },
  {
    path: 'README.md',
    group: 'Gradle & Root',
    language: 'markdown',
    description: 'Setup guide, Roku TV prerequisite, and architecture overview.',
    content: `# RokuCompose — Native Android Roku Wi-Fi Remote

A production-ready native Android remote control built with **Kotlin**, **Jetpack Compose (Material 3)**, **MVVM + StateFlow**, **Ktor Client**, **DataStore**, and **Coil**.

## Prerequisite on Your Roku Device
Enable local network control on the Roku TV or streaming player:
1. Go to **Settings > System > Advanced system settings > Control by mobile apps**
2. Set **Network access** to **Enabled** (or **Permissive** on older Roku OS builds).
3. Ensure your Android phone and Roku device are connected to the same Wi-Fi subnet.

## Building an APK on GitHub Actions
No Android Studio required — this project includes \`.github/workflows/build-android.yml\` and \`gradle.properties\` so GitHub can compile an installable debug APK automatically:
1. Extract \`RokuCompose-Android.zip\` and upload the **contents inside** the \`RokuCompose/\` folder to the root of your GitHub repository (make sure \`.github/workflows/build-android.yml\` sits at the repo root, not inside a subfolder).
2. Open your repository's **Actions** tab. Pushing to \`main\` or \`master\` starts **Build Android APK** automatically, or select it and click **Run workflow**.
3. When the job completes, scroll to **Artifacts** and download **RokuCompose-debug-apk**.
4. Unzip the download on your Android phone and install \`app-debug.apk\` (no signing secrets required).

## Opening in Android Studio
1. Extract this archive and open the root \`RokuCompose\` folder in Android Studio Ladybug (2024.2+) or newer.
2. Let Gradle sync the version catalog (\`gradle/libs.versions.toml\`) and \`gradle.properties\`.
3. Run on a physical Android device (API 26+) connected to your home Wi-Fi for real SSDP discovery (\`239.255.255.250:1900\`).

## Project Architecture
- \`data/model/RokuModels.kt\` — Device, Linked Roku TV, App, Input, Error, and UI state models.
- \`data/network/SsdpDiscoveryService.kt\` — Acquires \`WifiManager.MulticastLock\`, transmits \`M-SEARCH\` (\`ST: roku:ecp\`), parses \`LOCATION\` headers, fetches \`/query/device-info\`, and provides \`NsdManager\` fallback.
- \`data/network/RokuEcpClient.kt\` — Ktor CIO client enforcing RFC1918 private LAN IPs (\`10.x.x.x\`, \`172.16-31.x.x\`, \`192.168.x.x\`), XML parsing via \`XmlPullParser\`, \`keypress\`, \`keydown\`, \`keyup\`, \`Lit_\` text encoding, and channel launching.
- \`data/network/HybridTvRouter.kt\` — Optional Linked Roku TV routing so a Roku stick/player sends Power, Volume, Mute, and HDMI Input commands to its paired Roku TV.
- \`data/diagnostics/DiagnosticsLogger.kt\` — In-memory troubleshooting log buffer with severity filtering and export helpers.
- \`data/storage/DevicePreferencesRepository.kt\` — Persists saved devices, linked TVs, and last connected device ID with Jetpack DataStore.
- \`ui/viewmodel/RokuRemoteViewModel.kt\` — Full MVVM state orchestration, press-and-hold repeat coroutine jobs, Wi-Fi connectivity callbacks, auto-reconnect, debounced SSDP scanning, and error/retry recovery.
- \`ui/screens/\` & \`ui/components/\` — Dark-mode Material 3 remote, D-Pad with repeat hold, swipe touchpad, real-time keyboard modal, TV input switcher, Linked Roku TV sheet, device discovery sheet, diagnostics sheet, and searchable channel grid.
`,
  },
];

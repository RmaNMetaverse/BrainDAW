# BrainDAW

BrainDAW - Best Digital Audio Drug Tool - Free Brainwaves + EMDR Bilateral Beats + Nature Sounds + Pad Synth



https://github.com/user-attachments/assets/9159a4c3-22fe-46c6-b3c5-516fb022c5d0


BrainDAW is a single-window sound studio that combines brainwave tones, field-recorded nature, generative synth pads, and bilateral beats. The same interface ships as an offline web app, a Tauri desktop app, and a Capacitor mobile app.

| Platform | Distribution |
| --- | --- |
| Web and PWA | [Open BrainDAW](https://rmanmetaverse.github.io/BrainDAW/) or download the web ZIP from [GitHub Releases](https://github.com/RmaNMetaverse/BrainDAW/releases). |
| Windows | EXE and MSI installers in the desktop release. |
| macOS | Universal DMG in the desktop release. |
| Android | Signed APK for direct installation and an unsigned App Bundle for Google Play in the Android release. |
| iOS | Simulator app in the iOS preview. Device and TestFlight builds require Apple signing and provisioning. |

## Use the studio
https://github.com/user-attachments/assets/4ddbce67-421e-4e2a-969d-102f1ce68fca


Click the current session preset in the transport to browse the grid, choose a preset, and press Play. Use stereo headphones for binaural and bilateral playback. Each engine has a level and an independent power switch. Switching off fades and stops that engine's audio processing while keeping its level and settings. Space toggles playback, M toggles master mute, and 1–4 toggle the engines in channel order.

In **Nature → Nature blend**, drag toward a corner to bring its sound forward. The defaults are Fireside, Rainstorm, Ocean Coast, and Rainforest. **Center mix** sets each share to 25%. Select a corner below the pad to choose its source and edit its own controls. The arrow keys move the pad and Home centers it. Switching corners keeps the edits you already made.

In **Bilateral Beats**, set pulse length from 20 ms to 2.4 seconds. Drag the points on the **Amp envelope** or use the attack, decay, sustain, and release faders. **Kick sound** controls the waveform, pitch drop and its decay, harmonics, transient, drive, and stereo width. Pulses fit within a beat by default. **Let tails overlap** lets longer pulses ring underneath following beats and rests.

**Alternate** moves continuously between ears and **Alternating sets** adds quiet gaps when tails are fitted. Both draw on the left–right audio concept used in EMDR. The other patterns provide paired or spaced pulses for musical mixes. The engine is for listening and sound design. EMDR therapy is delivered by a trained clinician. [EMDR International Association](https://www.emdria.org/about-emdr-therapy/experiencing-emdr-therapy/)

The preset library displays a grid with engine icons. Combine text search, categories, and engine filters. **Only selected engines** restricts results to mixes with exactly those engines enabled. **Bilateral rhythms** contains five new mixes, including three with Bilateral Beats alone. Presets and JSON exports store engine power, levels, the Nature blend, and Bilateral parameters. Older presets open with Bilateral Beats off. Older single-biome mixes open at the corner that holds their original sound.

Use the preset library to save, load, and move mixes as JSON. Use the timeline to set timed carrier and beat ramps. Nature accepts individual audio files, a manifest with its recordings, or a previously exported biome ZIP. Presets and imported recordings are stored on the current device. The PWA caches its built-in recordings and worklets for offline use.

See the [field recording credits](public/biomes/credits.md) and the three engineering specifications in the repository root.

## Build and verify

Use Node.js 22 or later. The web app requires a browser with AudioWorklet support and HTTPS or localhost.

```sh
npm ci
npm run dev
npm run typecheck
npm run build
npm test
npx playwright install chromium
npm run test:browser
```

- **Desktop** — Install the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) and run `npm run tauri -- dev` or `npm run tauri -- build` on the target desktop OS. GitHub installers are unsigned on Windows and ad-hoc signed on macOS.
- **Android** — Install JDK 21 and Android SDK 36. Run `npm run mobile:sync -- android` and open `mobile/android` in Android Studio. To verify a debug APK on a running emulator, run `node scripts/check-android.mjs` with one device attached to ADB.
- **iOS** — Use Xcode 26 or newer. Run `npm run mobile:sync -- ios` and open `mobile/ios/App/App.xcodeproj`. Build the App scheme for a simulator, or select your Apple development team and provisioning for a device running iOS 16.4 or newer.

The [Actions workflows](https://github.com/RmaNMetaverse/BrainDAW/actions) validate the web app, deploy Pages from `main`, and build platform artifacts from `web-v*`, `desktop-v*`, `android-v*`, and `ios-v*` tags. The release jobs publish after the corresponding build and automated checks succeed.

### Android APK updates

Use `BrainDAW-Android.apk` from the Android release. Starting with Android v0.2.3, GitHub APKs share a signing certificate and install over earlier APKs from this release line. GitHub Actions installs the previous signed APK and tests the update before publication.

Earlier `BrainDAW-Android-debug.apk` downloads used different signing keys. Before removing one, load each saved mix and use **Presets → Export current**. Use **Nature → Export biome** for any custom biomes. Save the files outside the app, then uninstall the old preview, install the signed APK, and import your files. If a restored preset uses a custom biome, reselect the imported biome and save the mix again.

For each Android release, increment `versionCode` and set `versionName` in `mobile/android/app/build.gradle` before tagging `android-v<versionName>`. Preserve the PKCS12 keystore with alias `braindaw-github` and a secure password backup. The workflow uses `ANDROID_RELEASE_KEYSTORE` (base64-encoded keystore) and `ANDROID_RELEASE_PASSWORD` (keystore password) from GitHub Actions secrets and checks the resulting APK against the pinned public certificate digest. If Google Play and GitHub should update each other's installs, configure Play App Signing to use the same app signing key. The Play upload key is separate.

Physical mobile devices are needed to verify their lock-screen behavior across OS updates, interruptions, and battery-saving settings.

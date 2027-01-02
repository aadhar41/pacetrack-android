# PaceTrack

PaceTrack is an offline-first activity tracker for Android. It supports GPS-based and manual workout logging, stores activity records locally on the device, and summarizes workout history and progress.

> **Current Android download:** [Download the latest PaceTrack APK](https://github.com/aadhar41/pacetrack-android/releases/download/v1.0.31/PaceTrack-v1.0.31.apk)
>
> This is a debug APK for testing. The repository is private, so downloading the release requires access to it.

## Contents

- [Current progress](#current-progress)
- [Features](#features)
- [Technology used](#technology-used)
- [How to use PaceTrack](#how-to-use-pacetrack)
- [Screenshots](#screenshots)
- [Data and privacy](#data-and-privacy)
- [Project structure](#project-structure)
- [Requirements](#requirements)
- [Development setup](#development-setup)
- [Build the Android app](#build-the-android-app)
- [Available commands](#available-commands)
- [Testing and limitations](#testing-and-limitations)
- [Contributing](#contributing)

## Current progress

| Area | Status |
| --- | --- |
| React-based Android app shell | Implemented with Capacitor |
| Local activity database | Implemented with Dexie and IndexedDB |
| Manual activity logging | Implemented for six activity types |
| GPS recording | Implemented for walking, running, and hiking |
| Activity history, filtering, and deletion | Implemented |
| Summary dashboard and activity breakdown | Implemented |
| JSON activity backup export | Implemented |
| Automated Android debug APK workflow | Configured in GitHub Actions |
| Automated app tests | Not yet implemented |
| Cloud sync, accounts, and remote backup | Not implemented |
| Goals and achievements | Not implemented in the app UI |

The current release is version **1.0.0** (`versionName` 1.0, Android `versionCode` 1). The available download is a debug APK, not a Play Store or production-signed package.

## Features

### Track and log workouts

- Record walking, running, and hiking with GPS.
- Start, pause, resume, and finish a GPS recording.
- See elapsed time, GPS distance, average pace, and captured GPS sample count while recording.
- Add activities manually, including walking, running, hiking, physiotherapy, stair stepper, and swimming.
- Enter dates, duration, distance, steps, elevation gain, calories, and notes where applicable.
- Add activity-specific information such as hiking trail and difficulty, swimming pool length/laps/stroke, physiotherapy focus/exercises, or stair-stepper floors/resistance.

### Review progress

- View total recorded distance, active time, and logged steps on the Home screen.
- See recent activities and open the complete activity log.
- Filter the log by activity type.
- View per-activity session counts, duration, and distance on the Progress screen.
- Delete a workout from the activity list.

### Keep and export activity data

- Store workouts on the device using IndexedDB through Dexie.
- Keep the app usable without an account or network connection for local logging.
- Export activity records to a dated JSON backup from the Profile screen.

## Technology used

| Technology | Role |
| --- | --- |
| JavaScript and JSX | App logic and React components |
| React 19 | User interface |
| Vite 8 | Web development server and production asset bundler |
| Tailwind CSS 4 | Utility-based styling |
| Apache Capacitor 8 | Packages the web app as an Android app and connects native capabilities |
| Capacitor Geolocation | Requests location permission and records GPS positions |
| Dexie 4 | IndexedDB database access |
| Lucide React | Interface icons |
| Java | Native Android `MainActivity` bridge entry point |
| Gradle 8.14.3 | Android build system |
| AndroidX | Native Android support libraries |
| GitHub Actions | Builds and uploads the Android debug APK |

PaceTrack is a React web application embedded in a Capacitor Android WebView; it is **not** a React Native app.

## How to use PaceTrack

### Install the Android APK

1. Download the [latest PaceTrack APK](https://github.com/aadhar41/pacetrack-android/releases/latest/download/PaceTrack-v1.0.0.apk).
2. Open the downloaded APK on an Android device and approve installation if Android asks.
3. Open PaceTrack. Workout data is stored locally on that device.

Only install APKs from a source you trust. This release is a debug build for evaluation.

### Log an activity manually

1. On **Home**, tap an activity type or open **Record**.
2. Choose the activity type and **Add Manually**.
3. Enter the date and duration, then fill in the available activity-specific fields.
4. Add optional steps, calories, and notes if desired.
5. Tap **Save Workout Offline**.

Walking, running, and hiking manual entries require distance. Swimming distance is calculated from pool length and laps. Physiotherapy and stair-stepper entries have their own detail fields.

### Record an activity with GPS

GPS recording is available for walking, running, and hiking:

1. Choose one of these activities and select **GPS Tracking**.
2. Tap **Start GPS** and grant location permission.
3. The app records time and sufficiently accurate location samples while displaying distance and pace.
4. Tap **Pause** to pause the timer and location watcher. While paused, use **Resume** to continue or **Finish** to save the workout.

GPS requires device location services and permission. If permission is denied or GPS is unavailable, use manual entry.

### Review, filter, and export

- Open **Log** to see saved workouts. Use the activity filters to narrow the list.
- Use the delete icon on a workout card to remove that workout and its associated GPS points.
- Open **Progress** for per-activity totals.
- Open **Profile** and tap **Export JSON Activity Backup** to download a backup file.

## Screenshots

<table>
  <tr>
    <td align="center">
      <img src="public/screenshots/01-home-dashboard.jpg" alt="PaceTrack home dashboard" width="240">
      <br>
      <strong>Home dashboard</strong>
    </td>
    <td align="center">
      <img src="public/screenshots/02-home-dashboard-scrolled.jpg" alt="PaceTrack home dashboard with recent activities" width="240">
      <br>
      <strong>Home dashboard with recent activities</strong>
    </td>
  </tr>
  <tr>
    <td align="center">
      <img src="public/screenshots/03-record-options.jpg" alt="PaceTrack record activity options" width="240">
      <br>
      <strong>Record activity options</strong>
    </td>
    <td align="center">
      <img src="public/screenshots/04-manual-workout-entry.jpg" alt="PaceTrack manual workout entry form" width="240">
      <br>
      <strong>Manual workout entry</strong>
    </td>
  </tr>
  <tr>
    <td align="center">
      <img src="public/screenshots/05-gps-tracking.jpg" alt="PaceTrack GPS tracking screen" width="240">
      <br>
      <strong>GPS tracking</strong>
    </td>
    <td align="center">
      <img src="public/screenshots/06-activity-log.jpg" alt="PaceTrack activity log" width="240">
      <br>
      <strong>Activity log</strong>
    </td>
  </tr>
  <tr>
    <td align="center">
      <img src="public/screenshots/07-progress-dashboard.jpg" alt="PaceTrack progress dashboard" width="240">
      <br>
      <strong>Progress dashboard</strong>
    </td>
    <td align="center">
      <img src="public/screenshots/08-profile.jpg" alt="PaceTrack profile and backup export" width="240">
      <br>
      <strong>Profile and backup export</strong>
    </td>
  </tr>
  <tr>
    <td align="center">
      <img src="public/screenshots/09-activity-details.jpg" alt="PaceTrack activity details" width="240">
      <br>
      <strong>Activity details</strong>
    </td>
    <td align="center">
      <img src="public/screenshots/10-edit-workout.jpg" alt="PaceTrack edit workout form" width="240">
      <br>
      <strong>Edit workout</strong>
    </td>
  </tr>
</table>

## Data and privacy

Activity records are stored in the app's local IndexedDB database (`PaceTrackDB`). GPS samples include coordinates, altitude when available, accuracy, timestamp, and sequence. The app does not currently implement user accounts, cloud synchronization, or remote backup.

The JSON backup contains activity records and may contain sensitive location information. Store and share exported files carefully. Uninstalling the app or clearing its storage may remove local records; keep a backup if you need to preserve them.

## Project structure

```text
.
├── .github/
│   ├── ISSUE_TEMPLATE/           # Bug and feature issue forms
│   ├── PULL_REQUEST_TEMPLATE.md  # Pull request checklist
│   ├── dependabot.yml            # npm and Actions dependency updates
│   └── workflows/android.yml      # Android release APK build
├── android/                      # Native Capacitor Android project
├── public/
│   └── screenshots/              # Renamed PaceTrack UI screenshots
├── src/
│   ├── db/database.js            # Dexie database and activity types
│   ├── domain/metrics.js         # Distance, pace, speed, and time helpers
│   ├── App.jsx                   # App screens and activity workflows
│   ├── App.css
│   ├── index.css
│   └── main.jsx                  # React entry point
├── capacitor.config.json
├── package.json
└── vite.config.js
```

## Requirements

For web development:

- Node.js compatible with the versions in `package.json` (the current Android workflow uses Node.js 22).
- npm.

For a local Android build:

- JDK 21 (the GitHub Actions workflow uses Temurin 21).
- Android SDK with API 36 installed.
- Android Gradle dependencies downloaded by the Gradle wrapper.

## Development setup

```bash
git clone https://github.com/aadhar41/pacetrack-android.git
cd pacetrack-android
npm ci
npm run dev
```

Vite prints the local development URL in the terminal. The browser development build can use browser location permission where supported. Native Android GPS behavior should be tested in the Android app on a device with location enabled.

## Build the Android app

Build the web assets, sync them into the Capacitor Android project, then build a debug APK:

```bash
npm ci
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```

On Windows, run the Gradle wrapper with:

```powershell
.\gradlew.bat assembleDebug
```

The APK is written to:

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

The GitHub Actions workflow runs on pushes to `main` and can also be started manually. It uploads `PaceTrack-debug-apk` as a workflow artifact.

## Available commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Build web assets into `dist/` |
| `npm run lint` | Run ESLint |
| `npm run preview` | Preview the production web build |
| `npx cap sync android` | Copy web assets and plugin configuration into Android |
| `cd android && ./gradlew assembleDebug` | Build the Android debug APK |

## Testing and limitations

- The package does not define an `npm test` script, and no app-specific automated test suite is present.
- The native Android directory includes generated example JUnit/Espresso tests, not comprehensive PaceTrack behavior tests.
- GPS recording depends on Android location permission, device settings, and location accuracy.
- Data is local to the app installation; there is no account or cross-device sync.
- The release workflow produces a debug APK. A signed production release and Play Store deployment are not configured.

## Contributing

For a code change, describe the issue or feature, keep the change focused, and run `npm run lint` and `npm run build` when feasible. For GPS or Android changes, also verify the app on an Android device or emulator and report what was tested.

Do not include personal activity data or GPS coordinates in commits, issues, or pull requests.

See [CONTRIBUTING.md](CONTRIBUTING.md), [SUPPORT.md](SUPPORT.md), and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) for contribution, support, and community guidance.

## License

PaceTrack is licensed under the [MIT License](LICENSE).

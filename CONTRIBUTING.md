# Contributing

Thanks for your interest in improving PaceTrack.

## Development

```sh
npm ci
npm run dev
```

Before submitting a pull request, run:

```sh
npm run lint
npm run build
```

For Android or GPS changes, sync and build the Android project, then test on an Android device or emulator when possible:

```sh
npx cap sync android
cd android
./gradlew assembleDebug
```

## Pull requests

- Explain the problem and summarize the change.
- Keep changes focused and update the README when setup or user behavior changes.
- Include validation results and state clearly if a check could not be run.
- Do not commit credentials, personal workout data, or GPS coordinates.
- Do not claim a security or privacy property that the code does not provide.

## Community

- Use the bug-report or feature-request templates for GitHub issues.
- Read the [Code of Conduct](CODE_OF_CONDUCT.md) before participating.
- Read the [Support guide](SUPPORT.md) before requesting help.
- Report suspected vulnerabilities through the [security policy](SECURITY.md).

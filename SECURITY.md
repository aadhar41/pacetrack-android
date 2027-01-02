# Security Policy

## Reporting a vulnerability

Please report suspected vulnerabilities through GitHub private vulnerability
reporting for this repository:

https://github.com/aadhar41/pacetrack-android/security/advisories/new

Do not open a public issue for a security vulnerability. Include enough detail
to reproduce the problem, the affected version or commit, and the potential
impact. Remove personal workout data, GPS coordinates, credentials, and other
secrets before sharing an example.

## Response expectations

The maintainer will acknowledge a valid report when possible, investigate the
issue, and coordinate a fix and disclosure timeline. Response times are not
guaranteed because this is a maintained personal project.

## Security considerations

- PaceTrack stores activity records and GPS samples locally in IndexedDB.
- JSON backups can contain sensitive activity and location information.
- The app currently has no account, cloud synchronization, or remote backup.
- Android GPS permission and local storage behavior should be tested on a real
  device when a change affects them.

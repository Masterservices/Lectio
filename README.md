# Lectio

A mobile app for reading PDF documents comfortably, on Android and iOS.
Built with Expo, React Native and TypeScript. Interface in French, English, Arabic, Russian and German.

Current state: application shell only. PDF import and reading are not implemented yet.
See the [roadmap](docs/ROADMAP_STATUS.md).

## Getting started

Requires Node.js 22.13+ or 24.3+.

```sh
npm install
npm start
```

Scan the QR code with an Expo Go version that supports SDK 58.

## Checks

| Command | Purpose |
| --- | --- |
| `npm run check` | Types, lint and tests |
| `npm run bundle:android` / `bundle:ios` | Production JavaScript bundles |

The web target exists only to inspect the interface during development.

## Documentation

- [Master specification](LECTIO_MASTER_SPEC.md)
- [Architecture](docs/LECTIO_ARCHITECTURE.md) and [interface](docs/architecture/UI.md)
- [Decisions](docs/DECISIONS.md) and [open questions](docs/OPEN_QUESTIONS.md)
- [Milestone reports](docs/reports/)

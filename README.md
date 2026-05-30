# yes-engineer

Yes Engineer is a mobile companion for Claude Code.

It contains two separate parts:

- `apps/mobile`: Flutter Android/iOS app for scanning the remote URL, opening the terminal, and browsing basic project file metadata.
- `packages/claude-remote-yes`: npm-installable Claude Remote server and Claude Code slash command helper.

## Mobile App

```bash
cd apps/mobile
flutter pub get
flutter build apk
```

The APK is written to:

```text
apps/mobile/build/app/outputs/flutter-apk/app-release.apk
```

## Claude Remote Yes

Install the remote server globally:

```bash
cd packages/claude-remote-yes
npm install -g .
```

The install script creates a user-level Claude Code command:

```text
~/.claude/commands/claude-remote-yes.md
```

In any project:

```bash
claude
```

Then run:

```text
/claude-remote-yes
```

It starts the remote server in the background, prints a URL and QR code, and serves the current project directory to the mobile app.

## Notes

- Default port: `3721`
- If the port is occupied, the remote server attempts to stop the process using that port before restarting.
- This tool exposes a shell over your local network. Use it only on trusted networks unless you add authentication/tunneling.

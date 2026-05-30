const fs = require('fs');
const os = require('os');
const path = require('path');

const commandsDir = path.join(os.homedir(), '.claude', 'commands');
const commandPath = path.join(commandsDir, 'claude-remote-yes.md');
const commandExecutable = 'claude-remote-yes';

const command = `---
description: Start Claude Remote Yes in the current project
allowed-tools: Bash(${commandExecutable}:*)
---

Start Claude Remote Yes for this project, then show the connection output exactly as printed.

!\`claude-remote-yes --daemon\`
!\`claude-remote-yes --print-only\`

Important: Do not summarize the command output. Display the QR code block and URL verbatim.
`;

try {
  fs.mkdirSync(commandsDir, { recursive: true });
  fs.writeFileSync(commandPath, command, 'utf8');
  console.log(`[claude-remote-yes] Installed Claude command: ${commandPath}`);
} catch (err) {
  console.warn(`[claude-remote-yes] Could not install Claude command: ${err.message}`);
  console.warn('[claude-remote-yes] You can create ~/.claude/commands/claude-remote-yes.md manually.');
}

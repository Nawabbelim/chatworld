# Chat Universe, phase 1
1. Install Node.js (current LTS).
2. In this folder: `npm install`, then `npm start`.
3. Open http://127.0.0.1:4173 in desktop Chrome or Edge and create a passphrase.
4. Import your Instagram ZIP parts (no need to unzip) or message_1.json.

## How it fits together
- `parse.js`: repairs text, skips non-text, removes duplicates.
- `importWorker.js`: reads ZIPs in the background so the screen stays responsive.
- `vault.js`: encrypts before saving (PBKDF2 + AES-GCM).
- `App.jsx`: lock screen, import and reader.

If an import is interrupted, select the same files again. Saved messages are not duplicated.

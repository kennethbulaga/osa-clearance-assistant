# OSA Clearance Assistant

A Chrome extension (Manifest V3) for batch clearing and unclearing student e-clearance records directly from an active admin portal session, built for the **Office of Student Affairs (OSA)** and the **Supreme Student Council (SSC)**.

## Features

- **Clear & Unclear modes:** Switch between clearing and unclearing batches of students.
- **Smart ID parsing:** Paste raw text or upload a JSON array of student IDs; 8-digit IDs are automatically extracted, formatted, and deduplicated.
- **Probe before toggle:** Checks each student's current status first and skips already-processed records to avoid accidental toggles.
- **Session-expiry handling:** Detects non-JSON responses when your portal session expires and pauses safely.
- **Shadow DOM floating UI:** Non-intrusive progress panel with per-student status badges, live counters, a Stop button, and a minimize pill.

## Installation

1. Clone or download this repository.
2. Open Chrome and go to `chrome://extensions`.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select this repository folder.

## Usage

1. Sign in to the e-clearance admin portal in Chrome.
2. Click the **OSA Clearance Assistant** icon in your toolbar.
3. Choose **Clear** or **Unclear**.
4. Paste student IDs or click **Upload JSON** with an array format such as:
   ```json
   ["20250001", "20250002", "20250003"]
   ```
5. Click **Clear IDs** / **Unclear IDs** (or press `Ctrl + Enter`) to start.

## Permissions

- `activeTab` — Grants temporary access only to the tab you click the extension on.
- `scripting` — Injects `bot.js` into that active tab on demand.

All requests use your existing browser session against the current tab's origin. No data is sent to external servers.

## License

[MIT](LICENSE)

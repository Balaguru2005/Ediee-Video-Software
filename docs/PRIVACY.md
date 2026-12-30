# Privacy and security

## What leaves your device

Nothing, except model downloads you start. Pressing **Download** on an AI model fetches fixed files from huggingface.co, which sees your IP address as any website would. No media, text, project or usage data is sent. There is no analytics, account or cloud storage.

Two automated tests guard this: the built app is run offline with every outside request recorded, and narration and speech recognition run with outside requests blocked.

## Where data is kept

- **Web:** projects in IndexedDB, media in the browser's private file system. Clearing site data deletes both. Browsers may also delete them when the disk is full; use **Protect storage** on the project page and export project files as a backup.
- **Desktop:** projects in a folder you choose, an index in the app's data folder, and media where you left it.

## Safeguards

- Files are identified by their contents. Damaged ones are refused with a reason.
- Project files are validated before opening.
- AI models are pinned to exact versions. Weights must match a SHA-256 hash or they are discarded. The AI worker cannot use the network.
- The desktop backend reads only files you picked or it created, writes only where you chose to save, and never deletes files it did not create.
- FFmpeg conversion is limited to local files.

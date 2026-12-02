# World Chat Project Rules

## Automatic Patch Versioning & Changelog Sync
Whenever code in `world-chat` is modified for a user prompt or request:

1. **Always Bump Patch Version (Unless Specified Otherwise)**:
   - Increment the SemVer patch number (`x.y.Z` -> `x.y.(Z+1)`, or apply the exact version requested by the user) before committing or finishing.
2. **Keep All 4 Version Touchpoints Synchronized**:
   - `server/package.json`: `"version"`
   - `server/src/releases.js`: header/comments and prepend a new top entry to `RELEASE_HISTORY` (`commit: 'latest'`, incrementing `updateNumber`), stamping the prior top entry with its real short git commit hash
   - `server/public/index.html`: `<meta name="worldchat-version">`, `#dropdown-version-badge`, `#update-version-badge`, and `#update-notice-subtitle`
   - `server/public/app.js`: `CLIENT_APP_VERSION` and prepend the matching top entry to `DEFAULT_RELEASE_HISTORY` (keeping `commit` parity with `releases.js`)
3. **Summarize All Current-Prompt Fixes & Changes**:
   - Write clear, concise `highlights` summarizing every fix and change introduced in the current prompt.
   - Preserve streak secrecy: never expose streak minute thresholds (`1`, `3`, `5`, `7`, `9`, `11`, `13`, `15`, `"minutes"`) or flame tier color names (`red`, `orange`, `yellow`, `white`, `blue`) in user-facing release notes or tooltips.
4. **Verify Before Finishing**:
   - Run syntax checks (`node --check`) and release-manifest parity checks (`verify_app_updates_history.js`) after final edits.

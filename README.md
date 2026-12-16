# Slash Jobs Search

A local job search workspace that matches openings to skills you confirm. This is a development build. No sign-in is required to maintain a profile or compare jobs.

## Find a match

1. Open Profile and add skills separated by commas. Work habits and employment history do not affect a score.
2. Open Evidence to select Codex or Claude Code sessions, exported chats, a CV, or LinkedIn Skills and Positions CSV files. Review each suggestion and edit dates and titles under Profile. Plain-text chats need a User, Human or You prefix followed by a colon. Extraction uses local patterns and can miss or misinterpret statements.
3. Add a job manually, or use Sources in the installed app for Arbeitnow and employer boards on Greenhouse, Lever and Ashby. Use the board slug from the employer URL. Check the original listing, especially location, pay units and skill requirements. Coverage depends on what each feed provides. Scheduled refreshes and new-match indicators work while the app is open.
4. Save searches in Inbox. Each has an inclusive minimum from 0 to 100. A score is the number of confirmed required skills divided by all distinct required skills, multiplied by 100 and rounded down. Five requirements and one confirmed skill give 20%. Missing requirements leave the job unscored.
5. Constellation starts across all searches. It groups listings by cleaned URL or equivalent company, role and location. Shared titles can merge separate openings. Select a skill to preview changes, then confirm or remove it. Switch to List to browse without the map. Saved compares bookmarked roles at any cutoff.

## Privacy and limitations

The native app keeps an unencrypted SQLite database in its local app data directory. Exports include evidence. Protect both as personal files. The browser preview uses session storage. Use fictional data in previews. Erasing the profile does not erase exported files, original documents or provider records.

Agents are optional desktop features. Install the official Codex or Claude Code CLI on PATH. The app starts the CLI with separate configuration paths and a temporary working directory. It requests restricted tools. This is not an operating-system isolation boundary. Check the model, effort, destination and exact excerpt before each request. Automated redaction can miss names and secrets. Never approve sensitive information. Model access, CLI flags and costs depend on the provider and account. Disconnect before erasing your data.

The app never applies for a job or contacts an employer. There is no account sync or background service. Mobile packaging and independent platform verification are pending.

## Development

Use Node.js 22.18 or newer, stable Rust and the [Tauri platform prerequisites](https://v2.tauri.app/start/prerequisites/). From the repository root run the following commands.

```sh
npm ci
npm test
npm run build
cargo test --locked --manifest-path src-tauri/Cargo.toml
npm run tauri dev
```

For a browser-only preview run `npm run dev`. For a desktop bundle run `npm run tauri build` on each target system. Generated installers are under the Cargo target directory in release/bundle. Local builds are unsigned unless you configure signing separately.

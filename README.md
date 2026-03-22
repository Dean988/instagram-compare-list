# Instagram Compare List

A polished, privacy-first web app that compares Instagram `following` and `followers` exports directly in the browser.

## Why this exists

Instagram exports are useful, but checking who does not follow you back is still annoying.
This project gives you a fast local workflow:

- drag and drop your export files
- compare following vs followers instantly
- copy or export the final username list
- keep everything client-side, with no server upload

## Features

- Beautiful static interface with drag and drop upload
- Automatic comparison as soon as both lists are loaded
- Support for Instagram HTML exports such as `following.html` and `followers_*.html`
- Extra support for JSON, TXT, and CSV username lists
- Copy to clipboard and TXT export
- Zero backend: your private data stays on your machine
- Common Instagram export folders ignored by Git through `.gitignore`

## Privacy

This repository is intentionally set up so personal export files are not committed by mistake.
Ignored patterns include:

- `followers_and_following/`
- `contacts/`
- `followers_*.html`
- `following.html`
- common temporary result folders

## Quick start

No build step is required.

1. Clone the repository.
2. Open `index.html` in your browser.
3. Upload your `following` file(s).
4. Upload your `followers` file(s).
5. Read, copy, or export the usernames that do not follow you back.

## Optional local verification

Run the parser tests:

```bash
npm test
```

Run the CLI comparison helper:

```bash
npm run compare -- ./path/to/following.html ./path/to/followers_1.html
```

If you have multiple followers files:

```bash
npm run compare -- ./path/to/following.html ./path/to/followers_1.html ./path/to/followers_2.html
```

## Supported inputs

- Instagram HTML export
- Instagram JSON export
- Plain text with one username per line
- CSV or comma-separated usernames
- Direct Instagram profile URLs

## Project structure

```text
.
|-- index.html
|-- src/
|   |-- app.js
|   |-- parser.js
|   `-- styles.css
|-- scripts/
|   `-- compare.mjs
`-- tests/
    `-- parser.test.js
```

## Deploy

Because this is a static app, it can be deployed easily with GitHub Pages or any static hosting provider.

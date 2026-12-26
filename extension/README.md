# CardPool Chrome Extension (Manifest V3)

```bash
npm install
npm run build   # produces loadable dist/ with manifest.json
```

Load unpacked: open `chrome://extensions` (or `edge://extensions`) →
enable **Developer mode** → **Load unpacked** → select `extension/dist`.

API base defaults to `http://localhost:8080`. Minimal permissions:
`activeTab`, `storage`; host permissions only `amazon.in`, `flipkart.com`,
and the local API. JWT is kept in `chrome.storage.session`; passwords are
never stored. The checkout total is read only after you click
"Check CardPool savings" on a checkout page.

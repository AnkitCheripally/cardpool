# CardPool Chrome Extension (Manifest V3)

Shows "Save ₹X with CardPool (₹5 fee)" on Amazon.in / Flipkart checkout
pages — consent-first: the checkout total is read only after you click
**Check CardPool savings**.

## Build

```bash
cd extension
npm install
npm run build   # produces loadable dist/ with manifest.json
```

## Load unpacked (Chrome / Edge, 1 minute)

1. Make sure the backend is running (`./scripts/start.sh` from repo root,
   or see root [`README.md`](../README.md)).
2. Open `chrome://extensions` (Chrome) or `edge://extensions` (Edge).
3. Turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the `extension/dist` folder.
5. Pin CardPool, log in in the popup
   (`user@cardpool.local` / `User@12345` sandbox), then visit an
   Amazon.in / Flipkart checkout page and click **Check CardPool savings**.

After code changes: `npm run build`, then click the reload icon on the
extension card in `chrome://extensions`.

## Notes

- API base defaults to `http://localhost:8080`.
- Minimal permissions: `activeTab`, `storage`; host permissions only
  `amazon.in`, `flipkart.com`, and the local API.
- JWT is kept in `chrome.storage.session`; passwords are never stored.
- No card data is collected — offers come from the backend's tokenized,
  masked card references. See
  [`docs/SECURITY_AND_COMPLIANCE.md`](../docs/SECURITY_AND_COMPLIANCE.md).

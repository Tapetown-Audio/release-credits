# Deploy Checklist for `credits.tapetownstudio.com` and `@tapetown-audio/release-credits`

**HUMAN PUBLISH GATE:** Do NOT push to GitHub, publish to npm, run `wrangler deploy`, or modify Cloudflare / Wix DNS until Rasmus gives explicit approval.

Follows the exact same deployment pattern as `prep.tapetownstudio.com`, `sessions.tapetownstudio.com`, and `indielabels.tapetownstudio.com`: an asset-only Cloudflare Worker on account `5424c0e3f10e1e38d1033d320c68ff75`, a Cloudflare for SaaS custom hostname on the `tapetownrecords.com` zone, and one CNAME in the Wix DNS zone of `tapetownstudio.com`.

Never modify the existing `artists-origin.tapetownrecords.com` fallback origin, `artists.tapetownstudio.com`, `prep.tapetownstudio.com`, `sessions.tapetownstudio.com`, `indielabels.tapetownstudio.com`, or any other existing DNS record.

---

## 1. Local Pre-Deploy Verification

```sh
cd "/Users/tapetown/Documents/Gemini/Tapetown/Tapetown GEO/repos/release-credits"
npm test
npm run build
```

Confirm:
- All unit and CLI tests in `packages/core/test/release-credits.test.js` pass.
- `site/public/core/` is freshly synced from `packages/core/src/`.
- Local browser preview (`npm run dev` -> `http://127.0.0.1:8789`) loads with zero console errors, zero external network requests, and working Copy / Download / Import `.json` actions.

---

## 2. Publish GitHub Repo (`tapetown-audio/release-credits`) & npm Package

1. Create public repository `tapetown-audio/release-credits` on GitHub (MIT License, topics: `audio-engineering`, `music-credits`, `bandcamp`, `musicbrainz`, `discogs`, `json-ld`, `isrc`, `mixing`, `mastering`).
2. Push `main` and tag `v1.0.0` (if Zenodo is connected to `tapetown-audio`, tagging `v1.0.0` automatically mints a DOI from `CITATION.cff`).
3. Publish `@tapetown-audio/release-credits` from `packages/core/`:
   ```sh
   cd packages/core
   npm publish --access public
   ```

---

## 3. Create Cloudflare for SaaS Custom Hostname (`tapetownrecords.com` zone)

In the Cloudflare dashboard (account `5424c0e3f10e1e38d1033d320c68ff75`):
1. Open zone **tapetownrecords.com** -> **SSL/TLS** -> **Custom Hostnames** -> **Add Custom Hostname**.
2. Hostname: `credits.tapetownstudio.com`
3. Certificate: provided by Cloudflare, **HTTP validation**, default origin server (`artists-origin.tapetownrecords.com`), default minimum TLS.
4. Status starts as `pending` until Step 5's CNAME propagates.

---

## 4. Deploy Cloudflare Worker (`tapetown-credits`)

```sh
cd "/Users/tapetown/Documents/Gemini/Tapetown/Tapetown GEO/repos/release-credits/site"
npx wrangler whoami   # Confirm account 5424c0e3f10e1e38d1033d320c68ff75
npx wrangler deploy
```

Confirm Wrangler lists route `credits.tapetownstudio.com/*` on zone `tapetownrecords.com` and the `workers.dev` URL responds `200`.

---

## 5. Add One CNAME in Wix DNS (`tapetownstudio.com`)

1. Save a pre-write JSON backup of the Wix DNS zone (`GET https://www.wixapis.com/domains/v1/dns-zones/tapetownstudio.com`).
2. Add one CNAME record:
   - Type: `CNAME`
   - Host: `credits.tapetownstudio.com`
   - Value: `artists-origin.tapetownrecords.com`
3. Wait 1 to 5 minutes for Cloudflare HTTP DCV SSL certificate issuance to flip to `Active`.

---

## 6. Post-Deploy Checks

- `curl -I https://credits.tapetownstudio.com/` -> `HTTP/2 200`
- `curl -I https://credits.tapetownstudio.com/llms.txt` -> `HTTP/2 200`
- `curl -I https://credits.tapetownstudio.com/sitemap.xml` -> `HTTP/2 200`
- `curl -I https://credits.tapetownstudio.com/robots.txt` -> `HTTP/2 200`
- Validate the embedded JSON-LD at `https://credits.tapetownstudio.com/` with Schema Markup Validator.
- Submit `https://credits.tapetownstudio.com/sitemap.xml` in Google Search Console (`sc-domain:tapetownstudio.com`) and Bing Webmaster Tools.

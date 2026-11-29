# Store materials

What goes into the Chrome Web Store and Google Play listings. The dashboards are filled in by hand; nothing here
uploads anything.

| File | For |
|---|---|
| `chrome-web-store.zh-CN.md`, `chrome-web-store.en.md` | Chrome Web Store listing text and the privacy practices tab |
| `google-play.zh-CN.md`, `google-play.en.md` | Google Play listing text and the console forms (data safety, content rating, audience) |
| `../PRIVACY.md`, `../PRIVACY.zh-CN.md` | The privacy policy both stores link to |

## Screenshots

Generated, not committed (`store/screenshots/` is gitignored). All of them use the made-up sample resumes.

**Chrome Web Store** (1280 × 800, Chinese and English, light and dark):

```
pnpm store:screenshots
```

Writes `extension-<zh|en>-<1-filled|2-report|3-editor|4-privacy>-<light|dark>.png`.

**Google Play** (1104 × 2208, the 2 : 1 limit; Chinese interface, light and dark), on the emulator with the dev
debug APK installed as for the other device tests:

```
RAF_STORE_SHOTS=1 RAF_SERIAL=emulator-5554 npx playwright test --config mobile/e2e/playwright.config.ts -g Play
```

Writes `app-zh-<1-home|2-report|3-filled|4-resume|5-tracker>-<light|dark>.png`. The tracker shot names the test
page's host, 127.0.0.1.

Not made yet: Google Play's 1024 × 500 feature graphic and an English set of app screenshots.

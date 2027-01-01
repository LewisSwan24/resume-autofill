<picture><source media="(max-width: 767px) and (prefers-color-scheme: dark)" srcset=".github/images/hero-phone-dark.webp"><source media="(max-width: 767px)" srcset=".github/images/hero-phone-light.webp"><source media="(prefers-color-scheme: dark)" srcset=".github/images/hero-dark.webp"><img src=".github/images/hero-light.webp" width="880" alt="Resume Autofill. Fills a job application from your own resume. If it isn&#x27;t sure about a box, it leaves the box for you. A small form shows it: school and graduation are filled, the preferred city has two close matches for you to choose from, and the terms are left to you. Chrome extension and Android app; your resume stays on your device."></picture>

<a href="https://github.com/LewisSwan24/resume-autofill/releases/latest"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/images/btn-download-dark.webp"><img src=".github/images/btn-download-light.webp" height="44" alt="Download"></picture></a> <a href="https://github.com/LewisSwan24/resume-autofill/wiki"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/images/btn-wiki-dark.webp"><img src=".github/images/btn-wiki-light.webp" height="44" alt="Read the wiki"></picture></a> <a href="README.zh-CN.md"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/images/btn-lang-dark.webp"><img src=".github/images/btn-lang-light.webp" height="44" alt="中文"></picture></a>

<picture><source media="(max-width: 767px) and (prefers-color-scheme: dark)" srcset=".github/images/filled-phone-dark.webp"><source media="(max-width: 767px)" srcset=".github/images/filled-phone-light.webp"><source media="(prefers-color-scheme: dark)" srcset=".github/images/filled-dark.webp"><img src=".github/images/filled-light.webp" width="880" alt="One press fills the form. It adds a card for each school or job, and puts your files in the right upload boxes. A card by the button counts what went in. The screenshot shows a form after a fill, with the filled boxes outlined in green and the verification code left in red."></picture>

<picture><source media="(max-width: 767px) and (prefers-color-scheme: dark)" srcset=".github/images/report-phone-dark.webp"><source media="(max-width: 767px)" srcset=".github/images/report-phone-light.webp"><source media="(prefers-color-scheme: dark)" srcset=".github/images/report-dark.webp"><img src=".github/images/report-light.webp" width="880" alt="Every box gets an answer, or a reason. The side panel lists every box on the form. Pick one to jump to it, or change the answer right there. Filled means written and read back to check. Needs review means more than one answer fits. Not filled means left empty, with the reason beside it."></picture>

<picture><source media="(max-width: 767px) and (prefers-color-scheme: dark)" srcset=".github/images/rules-phone-dark.webp"><source media="(max-width: 767px)" srcset=".github/images/rules-phone-light.webp"><source media="(prefers-color-scheme: dark)" srcset=".github/images/rules-dark.webp"><img src=".github/images/rules-light.webp" width="880" alt="Three things it won&#x27;t do. It won&#x27;t guess: if two answers fit equally well, the box stays empty and it tells you. It won&#x27;t submit for you: it presses Next and stops before the last button. It won&#x27;t send your resume anywhere: there is no server and no account, and a page gets only the values its own boxes ask for."></picture>

<picture><source media="(max-width: 767px) and (prefers-color-scheme: dark)" srcset=".github/images/editor-phone-dark.webp"><source media="(max-width: 767px)" srcset=".github/images/editor-phone-light.webp"><source media="(prefers-color-scheme: dark)" srcset=".github/images/editor-dark.webp"><img src=".github/images/editor-light.webp" width="880" alt="Two resumes, side by side. Keep one in Chinese and one in English, and switch with one button. Import a PDF or Word file, and check each value before it is saved. The screenshot shows the resume library with a Chinese and an English resume."></picture>

## Install it

Download the file you need from [the latest release](https://github.com/LewisSwan24/resume-autofill/releases/latest).

**Chrome, 114 or later**

1. Unzip `resume-autofill-<version>-chrome.zip`.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and pick the folder.
4. Upload your resume as a PDF or Word file and check what was read, or start from a blank one. The two sample resumes only show how it works.
5. Open an application page and press the floating button.

To update, export a backup first (profile page > Import / Export > **Export JSON**), unzip the new version into the same folder, replacing its files, and press **Reload** on the extension's card. Removing the extension, or loading a new folder, starts with no resumes.

**Android 10 or later**

Open `resume-autofill-<version>-android.apk` on the phone and allow the install. From 0.5.0 the app carries a permanent signature. Versions up to 0.4.0 carry a test signature and cannot be updated in place: export all data in the old app, uninstall it, install the new one, and import the file on its first screen. Attachments are not in the exported file, so upload them again.

## Where it works

**Filled and scored on recorded pages**

- Campus portals in China: Moka and Feishu Recruiting, on a computer and on a phone.
- Applicant tracking systems: Workday, Greenhouse, Lever, Workable, Ashby, Rippling, Personio, BambooHR, JazzHR, Jobvite, Oracle, Zoho, Breezy, Gem, Manatal, Pinpoint, Recruitee and Teamtailor.

**Adapted, not yet checked on a real page**

- Campus portals in China: Beisen, Tencent, ByteDance and Nowcoder.
- Applicant tracking systems: PageUp, SmartRecruiters and SuccessFactors.

**Known by address, filled by the general rules, not yet checked on a real page**

- In China: Dayee, Gllue, MoSeeker, Zhaopin, 51job, YingJieSheng, Liepin, BOSS Zhipin, Lagou, Shixiseng, Guopin and NCSS.
- Elsewhere: iCIMS, Taleo, Avature, Dayforce, UKG, Eightfold, Phenom, BrassRing, Cornerstone, ADP and others. The extension's help page has the full list.

Other sites go through the general engine. It handles plain HTML forms, Ant Design, Element Plus, `react-select` and common dropdowns and button groups. Dropdowns from Arco, Semi, TDesign, Naive UI, iView, layui, Select2, Chosen, bootstrap-select, Vant and Ant Design Mobile are supported from those libraries' published source, and have not been tried on a real application page.

To check it, real application pages are recorded once, replayed offline and filled with a made-up resume. On 17 December 2026 that was 31 pages from 20 platforms. It filled 560 of the 574 boxes it should, got none wrong, and left alone all 293 that should stay empty.

## Besides filling

- **Applications.** A list of what you applied for, with deadlines, tests and interviews, reminders, and a calendar or table export. A list you keep in Excel can be brought in, and so can a group message with several jobs. Paste a recruitment e-mail and its time and link become a date, or a rejection or offer updates the record. Jobs can be added from a careers page that lists them, or from a job message pasted whole.
- **Writing.** Cover letters, interview sheets and e-mails start from what your resume and the application say. You change them and send them yourself. Written answers are kept for the next similar question, and so is what you filled in by hand, if you say so.
- **Forms sent as a file.** Choose a Word or Excel application form, or a PDF you can type in, and your resume goes into its boxes. You look over each one and save a new copy; the signature stays yours.
- **Your resume on paper.** Six templates, with your own order, size, colour and photo, saved as Word or PDF. A proofreader points out dates, wording and gaps, and the Chinese and English versions can be checked against each other. JSON Resume files can be read and written, and the data LinkedIn lets you download can be read in.
- **The job beside your resume.** What a job asks for, such as a degree, a major, days a week or work rights, is set next to what your resume says. Where the resume is silent, one press answers it. A resume can be tailored to a job as a version that keeps only what differs, and any two versions can be compared.
- **Between devices.** Resumes and applications sync over your own network or through an encrypted file. A single application can go to the phone as a QR code or a short text.
- **Offers.** Note down what each one gives and see them side by side.

All of it stays on your device, like the resume.

## On your phone

The Android app uses the same engine in its own browser: open a job link, tap fill, read the report, and undo it if you don't like the result. For places a browser can't reach, such as WeChat mini programs, it has a keyboard that types entries from your resume. It also keeps a list of your applications and reminds you before a deadline. [More about the app](https://github.com/LewisSwan24/resume-autofill/wiki/Android-App)

<picture><source media="(max-width: 767px) and (prefers-color-scheme: dark)" srcset=".github/images/steps-phone-dark.webp"><source media="(max-width: 767px)" srcset=".github/images/steps-phone-light.webp"><source media="(prefers-color-scheme: dark)" srcset=".github/images/steps-dark.webp"><img src=".github/images/steps-light.webp" width="880" alt="What happens when you press fill. Look: it finds the boxes in every frame of the page, and no resume data is sent yet. Match: it reads labels in Chinese and English and works out what each box asks. Fill: it writes one box at a time and reads each one back. Tell you: it outlines each box and lists what went in and what did not. Rules and word lists do the matching, with no AI model."></picture>

## Where your resume goes

It stays in your browser, or in encrypted storage on your phone. Each part of a page first says which boxes it has, and then gets only the values for those boxes. Files go only to a part with an upload box.

There is no server, no account and no analytics. Writing help is optional and runs on your own computer, with Chrome's built-in model or Ollama. The [privacy policy](PRIVACY.md) says what each permission is for.

## What it can't do

- A company's own unusual question stays empty and is marked for you.
- Extra cards are added with the form's own add button. If a section has no button it can recognise, only the cards already there are filled.
- There is no iPhone app. Sites that only allow WeChat login can't be opened in the Android app's browser, but the keyboard works in WeChat.

## Work on the code

You need Node.js 22 or later and pnpm.

```powershell
pnpm i
pnpm build              # then load .output/chrome-mv3 as an unpacked extension
pnpm fixtures:build
pnpm fixtures:preview   # practice forms at http://localhost:4173/native/, /antd/ and /element/
```

<details>
<summary><b>All commands</b></summary>
<br>

| Command | What it does |
|---|---|
| `pnpm dev` | Development mode |
| `pnpm build`, `pnpm zip` | Build the extension, package it |
| `pnpm typecheck` | Check the types of the extension and the practice forms |
| `pnpm test` | Unit tests |
| `pnpm test:drivers` | Each kind of control, in a real browser |
| `pnpm e2e`, `pnpm visual` | The built extension on the practice forms, and light and dark screenshots |
| `pnpm capture` | Record an application page. It only loads the page, with no filling and no clicks |
| `pnpm test:captured` | Replay the recorded pages and score every box |
| `pnpm live-check` | One run on a live page, with a made-up resume and every write blocked |

</details>

<details>
<summary><b>Where things are</b></summary>
<br>

| Folder | What's in it |
|---|---|
| `entrypoints/` | The background, the script in each page, the floating button, the side panel, and the options, welcome and help pages |
| `src/engine/`, `src/fill/` | Finding boxes, matching them, planning, filling and reporting |
| `src/drivers/`, `src/adapters/` | How each kind of control works, and what each site needs |
| `src/dictionary/` | Labels, options, sections and places in Chinese and English |
| `src/schema/`, `src/editor/` | What a resume holds (21 modules), and how it is edited |
| `src/wordForm/` | Filling Word, Excel and PDF application forms |
| `src/import/` | Reading PDF and Word files |
| `src/storage/`, `src/sync/` | Storage, the vault, and sync over your own network |
| `src/ai/`, `src/tailor/`, `src/audit/`, `src/templates/`, `src/recipes/`, `src/tracker/` | Optional helpers |
| `mobile/` | The Android app |
| `fixtures/synthetic/` | Practice forms |
| `scripts/`, `tests/` | Recording, checks and tests |

</details>

The wiki has more on [how it's built](https://github.com/LewisSwan24/resume-autofill/wiki/Architecture) and [how it's tested](https://github.com/LewisSwan24/resume-autofill/wiki/Development).

## License

[MIT](LICENSE). Designed by Lewis, built with Claude Code.

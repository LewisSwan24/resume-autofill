# Chrome Web Store: English listing

## Name

网申简历一键填写助手 / Resume Autofill

## Summary

The store takes the manifest's `description` and the dashboard cannot change it. It is now:

> One-click autofill of job application forms from a locally stored resume.

To change it, edit `description` in `wxt.config.ts` (132 characters at most).

## Description

Open an application page, press the button on the page, and the form is filled from the resume you keep in the extension.

What it does
• One-click fill: every frame of the form is filled. When the form has too few education, work or project entries, it adds them; your resume, photo, transcript and portfolio files go to the matching upload boxes.
• No guessing: a field it is not sure about is left empty and outlined for you to check. It never touches captchas, consent boxes or referral codes.
• Fill report: every field's result (filled, needs review, not recognised and so on), with a jump to the field so you can change it.
• Multi-page forms: it presses the page's own Next and fills page by page, and always stops before the final submit.
• Two languages: keep a Chinese and an English resume as a pair; one switch changes the resume and the interface.
• Local import: reads a PDF or Word resume on your own computer, or updates a resume you already keep from a newer file, and asks you to confirm each value before saving.
• Optional writing help: drafts long answers with Chrome's built-in AI or a local Ollama, on your own computer, and marks any number, year or name in a draft that your resume does not hold.
• Applications in one place: save a job from its page, keep deadlines, tests and interviews on a list, a board or a calendar, paste an invitation to read its date and place, and compare offers. Reminders only if you turn them on.
• Before you apply: compare the job with your resume, see pay and conditions the ad states, and wordings that deserve a second look.
• Letters and practice: a cover letter, follow-up e-mails and an interview sheet, made from your own resume for you to edit. The extension sends nothing.
• Resume files: six templates, exported to Word or printed to PDF, and earlier versions you can go back to.
• Also: several resumes, an encrypted vault, sync between your devices on your local network, and a library of your own answers.

Works on Chinese campus-recruiting platforms and on international applicant tracking systems; a general engine handles other sites.

Privacy
• Resumes and attachments stay in this browser. Nothing is uploaded, there is no account and no analytics.
• The extension only fills in. It never presses Submit for you.
• Full policy: https://github.com/LewisSwan24/resume-autofill/blob/main/PRIVACY.md

Open source (MIT): https://github.com/LewisSwan24/resume-autofill

## Category and languages

- Category: Tools
- Languages: Chinese (Simplified), English

## Privacy practices tab

**Single purpose**

Fill in job application web forms from a resume the user keeps locally in the extension.

**Permission justifications**

| Permission | Justification |
|---|---|
| `storage` | Keeps the user's resumes and settings in the browser. |
| `unlimitedStorage` | Attachments (resume PDF, photo, portfolio) can exceed the default quota. |
| `sidePanel` | The side panel shows the fill report and each field's result. |
| `webNavigation` | Finds the frames of a page, so an application form inside an embedded frame can be filled. |
| `alarms` | Updates the number on the toolbar icon (what is due today or tomorrow) and gives, at the right time, the reminders the user turned on. It makes no network request. |
| `notifications` (optional) | Shows those reminders: a deadline, a test or an interview from the user's own application list. Asked for only when the user turns reminders on, never at install. |
| Host permission (all sites) | Application forms are on thousands of different recruiting sites that cannot be listed in advance. The extension reads a page's form fields to count what it can fill, and writes into them only when the user presses Fill. |

**Remote code**: No. Every script ships inside the extension package.

**Data usage**

The form asks which kinds of user data the item collects. The extension handles a resume (name, contact details,
education, work history), answers some employers ask for (among them state of health, blood type and
disability, each only if the user gives it), the user's own list of applications, and the files the user attaches.
It keeps them in the browser and never sends them to the developer or anyone else. Recommended answers:

- Personally identifiable information: tick it. The extension stores it locally and enters it into forms the user
  chooses. An identity card number is kept only if the user types it in.
- Health information: tick it. The health answers above are stored locally and entered into forms that ask.
- Personal communications: tick it. A message about an interview that the user pastes in is read on the computer, and
  its text is kept in the application's notes unless the user unticks that.
- Website content: tick it. The text of a job ad is kept with the application the user saves.
- Financial and payment, authentication, location, web history, user activity: leave unticked. The extension keeps no
  card, bank or password details, and of the pages visited only the address of an application the user saves. Expected
  pay and the figures of an offer are the user's own notes and no payment data.
- Certify all three: not sold to third parties; not used or transferred for purposes unrelated to the single
  purpose; not used or transferred to determine creditworthiness or for lending.

Read the form's current wording before submitting: if it defines "collect" as sending data off the device only, all
of these can stay unticked.

**Privacy policy URL**: https://github.com/LewisSwan24/resume-autofill/blob/main/PRIVACY.md

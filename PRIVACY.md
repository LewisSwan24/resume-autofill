# Privacy

[中文](PRIVACY.zh-CN.md)

This covers the browser extension "Resume Autofill" (网申简历一键填写助手) and the Android app (网申简历填写). Both
are free and open source. Neither has a server, an account, analytics or ads.

## The short version

- Your resumes, attachments and application records stay on your own computer or phone.
- Nothing is sent to us or to anyone else. We do not collect, track or sell anything.
- A form gets your data only when you press Fill, and only on the page you are looking at.
- Neither the extension nor the app ever presses Submit for you.

## Browser extension

**Where your data lives.** Resumes and settings are kept in the browser's own extension storage
(`chrome.storage.local`), attachments in the extension's IndexedDB, both inside your browser profile. You can lock
them with a password of your own (Encrypted Storage Vault: AES-256-GCM, key derived with PBKDF2-SHA256). The key is
cleared after a time without use. Cover letters, notes and interview records are encrypted with them; the rest of the
application list (company, job, dates, job description) is not, so that reminders still work while the vault is locked.
The extension also keeps recent earlier versions of each resume, on this computer only, so that you can go back.

If you turn on "Keep long answers as I write", the long answers you type by hand on application pages you have filled
are kept too, on this computer only and for seven days, so that a page that times out does not lose them. It is off
until you turn it on. Questions about passwords, identity papers and bank details are left out. With the vault on they
are held only in the browser's memory, and go when it closes.

Short answers you choose to keep, such as how long your commute is, are stored with your resumes, in the same
encrypted vault if you use one, and are part of your backups. If you turn on "note short questions left unanswered",
the extension also keeps those questions and how often each came up, on this computer only: never what is on the page,
and no question that has not come up for 90 days. It is off until you turn it on, and turning it off deletes the list.

If you change a box after a fill and choose to have it done that way again, the box's name, the start of what your resume
said there and what you put instead are stored with your resumes in the same way. Nothing is remembered unless you tick
it, and each can be deleted in Answers.

Three more things are kept only when you ask for them. A copy of the answers you sent can stay with an application; phone
numbers and addresses are left out of it unless you tick them. For a form you leave half done, the page and the questions
still open can be noted, without your answers; the note goes once the application is marked as sent, and after 30 days at
the latest. A form file you are filling (Word, Excel or PDF) can be kept together with its answers until you save it, for
seven days at most, on this computer only. With the vault on, all three are encrypted under its key.

**What goes over the network.** The scripts that run in web pages and in the background make no network requests.
The extension's own pages may connect to one address only: a local Ollama on `127.0.0.1:11434` or
`localhost:11434`, and only if you turn on local AI. That is a program on your own computer; nothing leaves it.
A content security policy enforces this. The optional writing help can also use Chrome's built-in AI, whose model
runs inside Chrome on your computer.

**When you fill a form.** When you press Fill, the extension reads the form on the current page to work out what it
asks, and writes the matching parts of your resume into it, including files you attached for it to upload. The
page then holds them as if you had typed them. What the site does with a submitted application is up to that site
and its own privacy policy. Auto-advance presses only Next and stops at the last page; some sites save a draft when
Next is pressed.

**Permissions.**

| Permission | Why |
|---|---|
| `storage`, `unlimitedStorage` | To keep your resumes and attachments in the browser. Attachments can be larger than the default quota. |
| `sidePanel` | To show the side panel with the fill report. |
| `webNavigation` | To find the frames of a page, so forms inside embedded frames can be filled too. |
| `alarms` | To update the number on the toolbar icon and give the reminders you turned on. |
| `notifications` (optional) | Asked for only when you turn on reminders in the application list. The browser shows them on this computer, with the company and the job. |
| Access to all sites | Application forms are on thousands of different sites. The extension looks at a page's form fields to count what it can fill, and writes into them only when you press Fill. |

## Android app

**Where your data lives.** Your resumes, attachments, settings and application records live only on the phone, in
the app's own folder, encrypted with AES-256-GCM under a key kept in the Android Keystore. They are left out of
cloud backups and phone-to-phone transfers. The record of each fill holds counts only, never what was
filled in. A copy of your answers, a note of where you left a form and a half-filled form file are kept only when you
ask, for as long as in the extension.

**What goes over the network.** The app has no server and sends your data to no one. It uses the network for one
thing: the built-in browser, which opens the application pages you choose. That browser's sign-ins, cookies and page
cache are kept by the system WebView, unencrypted, and hold none of your resume; you can clear them in Settings.

**When you fill a form.** Only when you tap Fill does the app hand the page the parts of your resume it needs, and
the report lists what was handed over. You always press Submit yourself.

**Clipboard.** When you come back to the app and a new link is on the clipboard, the app reads it once, to offer to
open it, and keeps nothing unless you tap Open. You can turn this off in Settings.

**Reminders and shortcuts.** Deadline reminders come from the phone itself, without the network; the lock screen
shows only "An application deadline is coming up". Home-screen icons and long-press shortcuts you add show the
company name and are kept by your launcher.

**Resume keyboard.** If you turn on the resume keyboard in system settings, it reads a slim copy of your resume kept
on the phone for it, encrypted too, with no attachments and no ID numbers. The keyboard runs in its own process, has
no code that goes online, and does not record or learn what you type. The copy is deleted when you turn off "Show
my resume in the keyboard", when you open the app after turning the keyboard off in system settings, or when you
delete all data.

**Permissions.**

| Permission | Why |
|---|---|
| Internet | For the built-in browser to open the application pages you choose. |
| Notifications | For the deadline reminders you set. |
| Run at startup | To put your reminders back after the phone restarts. It reads nothing and only re-schedules. |

## Moving data between devices

You can export a file, or sync the extension and the app directly. Exports and sync streams are encrypted
(PBKDF2-SHA256 and AES-256-GCM) when you set a password. Direct sync connects the two devices on your local network
with no relay or lookup server. An exported file is outside the app's protection; if it has a password and you
forget it, nobody can open it, us included.

## Deleting your data

In the app, Settings can delete all data on the phone at once, and uninstalling deletes it too. In the browser,
removing the extension deletes its storage.

## Changes and contact

Changes to this policy are made in this file, so its history shows every version. Questions:
[GitHub Issues](https://github.com/LewisSwan24/resume-autofill/issues).

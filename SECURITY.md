# Security

Please report security problems privately, through GitHub's
**Report a vulnerability** button on the repository's Security tab, not in a
public issue. You will hear back within a week.

## What Milo protects

Notes can come from anywhere, so a note must not be able to harm your computer.

- **Files:** the page cannot read files directly. Notes embed files through a
  command that accepts only listed types (images, audio, notes, code, PDFs) up
  to 50 MB. Opening files in other apps uses the same check.
- **Saving:** writes replace the file in one step and refuse to overwrite a
  file that changed since it was opened, unless you confirm.
- **Content:** Markdown is never run as code. Links in cards are shown, not
  followed.
- **Network:** the page may load images from `https:` addresses, which means a
  note with a web image tells that site when you open it.

Modules are part of the app and have the same access as the rest of the page.

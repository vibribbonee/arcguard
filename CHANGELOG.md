# Changelog

## 1.1.4 — tighter screen

- Hints sit right under the rows instead of at the bottom of the screen.
- Pause reads "Pause for 30 min", then "Paused until …" with Resume; Switch now no longer repeats itself.
- The Now card shows only once the watcher reports, and says what's different instead of repeating the output.
- No separate Status row: it refreshes on its own; the Watcher row says Try again when the TV can't be reached.

## 1.1.3 — tidier

- Removes styles left over from the old screen. Nothing looks different.

## 1.1.2 — section icons

- Each section has its own icon; the Now card fits its content.

## 1.1.1 — new icon

- New icon: the TV's cable to the speaker, locked.

## 1.1.0 — built for the remote, sets itself up

- One row per setting: Up and Down pick, Left and Right change, Back returns to the menu. Changes save on their own; no Save button or dropdowns.
- Set up is one OK: starts with the TV and keeps Sound Out on the soundbar output in use now.
- The watcher restarts itself when an update replaces its script, and the app restarts a stopped or outdated watcher.
- Fixed: after pressing a button the remote cursor was lost and the arrows stopped working.
- Fixed: Down from the Settings tab could land on Pause and pause guarding by accident.
- The version is only in appinfo.json.

## 1.0.10 — shorter texts

- Hints and status messages are one short line each.

## 1.0.9 — startup recovery and remote navigation

- Check the installed Homebrew Channel hook when the app opens and restart the watcher if its recorded process is no longer running; retry if the root service is temporarily unavailable.
- Report watcher process state from the PID and process command line instead of trusting the last status file written before a crash.
- Start remote control on a focused Status tab and move focus through visible controls with the arrow keys.
- Validate watcher PID ownership before stopping a process, and avoid repeating background refresh error toasts.
- Keep local builds in a temporary directory, validate the IPK before replacing the same-version artifact, and preserve other package versions.
- Bump the package version and update build/install documentation.

**Validation status:** source changes have not yet been installed or exercised on a target TV. See README.

## 1.0.8 — repository source snapshot

- Split the TV UI into Status, Settings, and Service & Help tabs.
- Add settings for preferred output, enforcement, poll frequency, startup delay, and temporary pause.
- Query the webOS TV Sound Out API-adapter and avoid a redundant manual apply request when the reported output already matches the target.
- Add guarded retry behaviour intended to avoid repeatedly requesting the same output change when read-back does not change.
- Include Homebrew Channel startup hook, status diagnostics, log rotation, and SSH installation helper.
- Move toward official `@webos-tools/cli` packaging rather than hand-assembling IPK files.

**Validation status:** this is a development snapshot. The latest app source has not yet been confirmed as installed and working end-to-end on the original target TV. See README.

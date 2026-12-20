# Installation and first-run guide

ARC Guard is for **rooted LG webOS TVs**. It is not a normal, unprivileged LG Content Store app. The boot service relies on Homebrew Channel (HBC) root support and its startup-hook directory.

## Download

Get the IPK from [GitHub Releases](https://github.com/vibribbonee/arcguard/releases/latest), or install ARC Guard from the [Homebrew catalog](https://raw.githubusercontent.com/vibribbonee/webos-homebrew-catalog/main/repo.json).

## Build it yourself

Requirements: Node.js 20+, npm or pnpm, Python 3, and internet access to the npm registry. The build uses a disposable directory for the pinned CLI installation and package output.

```sh
./scripts/check.sh
./scripts/build.sh
```

The package will be written to `dist/ARCGuard_<version>.ipk`.

## Install with SSH (macOS / Linux)

Find the TV's IP address in its network settings. Replace `root@192.0.2.10` below with your own SSH destination; do not use the example address literally.

```sh
./scripts/install-over-ssh.sh dist/ARCGuard_<version>.ipk root@192.0.2.10
```

The script copies the IPK to `/tmp/ARCGuard-install.ipk` and asks webOS's `com.webos.appInstallService` to install it. Watch the final installer status. If it reports `ipk verified failed`, stop and collect the package-installer logs instead of repeatedly retrying the same build.

Alternatively, copy the IPK yourself:

```sh
scp dist/ARCGuard_<version>.ipk root@192.0.2.10:/tmp/
ssh root@192.0.2.10
```

Then run on the TV:

```sh
luna-send-pub -i 'luna://com.webos.appInstallService/dev/install' '{"id":"com.ares.defaultName","ipkUrl":"/tmp/ARCGuard_<version>.ipk","subscribe":true}'
```

Wait until the final status says installation succeeded. The first JSON response only indicates that the request was accepted; it is not proof that installation completed.

## First launch

1. Open **ARC Guard** from the TV launcher.
2. Press OK on **Set up**. ARC Guard starts with the TV from then on and keeps Sound Out on the soundbar output in use now (HDMI ARC / eARC if the TV is on its own speakers).
3. To test a different output, pick it under **Keep on** and press **Switch now**. Nothing is sent when Sound Out already matches.

Changes save on their own. Use the remote's arrows: Up and Down pick a setting, Left and Right change it, Back returns to the menu.

ARC Guard sends at most two switches for the same change and then stops retrying, so a soundbar that is off doesn't keep dropping. When the app opens it restarts a stopped watcher, and a watcher left running from an older version restarts itself with the new one.

If sound disappears or the soundbar keeps reconnecting, choose ARC in the TV's own Sound Out menu and turn off **Guard Sound Out**. If the app is unavailable, the SSH steps below turn it off.

## Emergency: stop enforcement over SSH

Connect over SSH as root and run the following to change the saved setting to disabled. This modifies ARC Guard's configuration only:

```sh
mkdir -p /var/lib/webosbrew/arcguard
if [ -f /var/lib/webosbrew/arcguard/config.env ]; then
  sed 's/^enabled=.*/enabled=0/' /var/lib/webosbrew/arcguard/config.env > /tmp/arcguard-config.env
  if ! grep -q '^enabled=' /tmp/arcguard-config.env; then echo 'enabled=0' >> /tmp/arcguard-config.env; fi
  cat /tmp/arcguard-config.env > /var/lib/webosbrew/arcguard/config.env
  rm -f /tmp/arcguard-config.env
else
  printf 'enabled=0\ntarget=external_arc\ninterval=3\nstartup_delay=20\npause_until=0\n' > /var/lib/webosbrew/arcguard/config.env
fi
```

The watcher reads the setting on its next polling cycle. If necessary, stop its recorded process:

```sh
if [ -f /var/lib/webosbrew/arcguard/watcher.pid ]; then
  pid="$(cat /var/lib/webosbrew/arcguard/watcher.pid)"
  case "$pid" in
    *[!0-9]*|'') ;;
    *)
      if kill -0 "$pid" 2>/dev/null && tr '\000' ' ' < "/proc/$pid/cmdline" 2>/dev/null | grep -Fq '/media/developer/apps/usr/palm/applications/org.webosbrew.arcguard/bin/arcguard-watch.sh'; then
        kill "$pid" 2>/dev/null || true
      fi
      ;;
  esac
  rm -f /var/lib/webosbrew/arcguard/watcher.pid
fi
```

## Remove automatic startup

In the app, choose **TV service → Start with the TV** and press OK twice. If the app cannot launch, the boot hook can be removed directly:

```sh
rm -f /var/lib/webosbrew/init.d/50-orgwebosbrew-arcguard
if [ -f /var/lib/webosbrew/arcguard/watcher.pid ]; then
  pid="$(cat /var/lib/webosbrew/arcguard/watcher.pid)"
  case "$pid" in
    *[!0-9]*|'') ;;
    *)
      if kill -0 "$pid" 2>/dev/null && tr '\000' ' ' < "/proc/$pid/cmdline" 2>/dev/null | grep -Fq '/media/developer/apps/usr/palm/applications/org.webosbrew.arcguard/bin/arcguard-watch.sh'; then
        kill "$pid" 2>/dev/null || true
      fi
      ;;
  esac
  rm -f /var/lib/webosbrew/arcguard/watcher.pid
fi
```

This removes auto-start only. It does not uninstall ARC Guard or delete saved settings/logs.

## Security note

Rooted-TV access is powerful. Do not run install commands that overwrite kernel, rootfs, or tvservice. ARC Guard does not need to write those partitions. Do not post your SSH password, private key, account information, or unredacted secrets in issue reports.

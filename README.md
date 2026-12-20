<img src="app/icon.png" alt="" width="64" height="64" align="right">

# ARC Guard

Keeps a rooted LG webOS TV's sound on your soundbar. When the TV switches Sound Out on its own, ARC Guard switches it back.

![ARC Guard on the TV: guarding is on, Sound Out stays on HDMI ARC / eARC](docs/sound-out.jpg)

## Features

- **Switches back** to HDMI ARC/eARC (or the output you choose) when the TV changes it.
- **Pause** for 30 minutes to use the TV speakers.
- **Sets itself up**: starts with the TV and restarts its watcher if it stops.

## Install

1. In **Homebrew Channel → Settings → Add repository**, add the [catalog](https://raw.githubusercontent.com/vibribbonee/webos-homebrew-catalog/main/repo.json) and install **ARC Guard**. Or get the IPK from [Releases](https://github.com/vibribbonee/arcguard/releases/latest).
2. Open ARC Guard and press OK on **Set up**. It keeps the output you use now.

Up and Down pick a setting, Left and Right change it. Changes save on their own.

Tested on LG UP78 (43UP78006LB), webOS 6.3.2-425. Sound Out options differ by model.

[Manual install and troubleshooting](docs/INSTALLATION.md) · [Sources and credits](docs/SOURCES_AND_CREDITS.md)

## Contributing

Pull requests are welcome. Describe the change and how you tested it.

[MIT license](LICENSE). OpenAI Codex assisted with development, testing, and documentation.

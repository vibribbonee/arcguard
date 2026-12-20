<img src="app/icon.png" alt="" width="64" height="64" align="right">

# ARC Guard

Keep your soundbar selected on a rooted LG webOS TV. ARC Guard restores HDMI ARC or eARC when the TV switches to another output.

## Features

- **Restore HDMI ARC/eARC.** Switch back to your soundbar automatically when the TV selects another output.
- **Test or pause.** Switch once to try an output, or pause for 30 minutes to use the TV speakers.
- **Sets itself up.** One OK starts it with the TV. It restarts its watcher if it stops, and after an update.

![ARC Guard’s Sound Out settings and the current output](docs/output-settings.jpg)

## Install

1. Open **Homebrew Channel → Settings → Add repository** and enter the [Homebrew catalog URL](https://raw.githubusercontent.com/vibribbonee/webos-homebrew-catalog/main/repo.json), or download the [IPK from Releases](https://github.com/vibribbonee/arcguard/releases/latest).
2. Open ARC Guard and press OK on **Set up**. It keeps Sound Out on the soundbar output in use now. Changes save on their own.

Version 1.0.9 was tested on LG UP78 (43UP78006LB), webOS 6.3.2-425. Sound Out options vary by model and firmware.

[Manual installation and troubleshooting](docs/INSTALLATION.md) · [Sources and credits](docs/SOURCES_AND_CREDITS.md)

## Contributing

Pull requests are welcome. Describe the change and how you tested it.

[MIT license](LICENSE). OpenAI Codex assisted with development, testing, and documentation.

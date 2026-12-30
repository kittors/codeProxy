# Codex on its own

Nothing else to install: you change one configuration file. Good if you only use Codex and rarely switch models.

---

## Install Codex

Take the desktop app or the command line, or both. They read the same configuration file.

::: tabs
== Desktop app
Codex is now part of the ChatGPT desktop app. After installing it, switch to Codex at the top left.

::: links
- [macOS (Apple silicon)](https://persistent.oaistatic.com/codex-app-prod/Codex.dmg) DMG
- [Windows](https://get.microsoft.com/installer/download/9PLM9XGG6VKS?cid=website_cta_psi) From the Microsoft Store
- [Linux (x64)](https://persistent.oaistatic.com/codex-app-prod/linux/deb/latest/chatgpt_amd64.deb) DEB package
- [Linux (ARM)](https://persistent.oaistatic.com/codex-app-prod/linux/deb/latest/chatgpt_arm64.deb) DEB package
:::
== Command line
macOS and Linux:

```bash
curl -fsSL https://chatgpt.com/codex/install.sh | sh
```

Windows:

```powershell
powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex"
```

If you have Node.js, npm works too:

```bash
npm install -g @openai/codex
```
:::

## Open the configuration file

It is called `config.toml` and lives in the `.codex` folder of your home directory. These commands create it if it is not there yet.

::: tabs
== macOS
```bash
mkdir -p ~/.codex && touch ~/.codex/config.toml && open -e ~/.codex/config.toml
```
== Windows
Run this in PowerShell and answer Yes if it offers to create the file:

```powershell
mkdir -Force "$env:USERPROFILE\.codex" | Out-Null; notepad "$env:USERPROFILE\.codex\config.toml"
```
== Linux
```bash
mkdir -p ~/.codex && nano ~/.codex/config.toml
```
:::

## Paste this into it

The address, the key and the model are already filled in for you. Copy it with the button at the top right, paste it and save.

```toml config.toml
model_provider = "relay"
model = "{{model}}"

[model_providers.relay]
name = "{{site_name}}"
base_url = "{{base_url}}"
wire_api = "responses"
experimental_bearer_token = "{{key}}"
```

> [!NOTE] Is there something in the file already?
> The first two lines belong at the very top, before any `[section]`. If `model` or `model_provider` is already there, change its value instead of adding a second one. Put the `[model_providers.relay]` part at the end.

> [!WARNING] This file holds your key
> Do not send it to anyone or commit it to a repository.

## Open Codex again

Codex reads its settings only when it starts, so quit it completely first.

::: tabs
== Desktop app
The name you entered at the bottom left and the model at the bottom right mean it is connected. You do not need to sign in to ChatGPT.

![The name at the bottom left, the model at the bottom right](builtin:direct-app)
== Command line
Go to your project folder, run `codex` and say what you want:

```bash
cd your-project
codex
```

![It reads the code, edits the files and runs the tests](builtin:direct-cli)
:::

## Change the model

`/model` and the menu in the app show the list that comes with Codex, which is not the list of models you can use. To change it, copy a name from Models on this site, put it in the `model` line of the file and open Codex again.

If you switch often, "Codex through magpie" saves you the trouble: there you pick models inside Codex.

## If something goes wrong

**It says 401 or that the key is invalid.** Check that the `experimental_bearer_token` line is complete and has both quotation marks.

**It says the model does not exist.** Your key cannot use that model. Take one from Models on this site.

**You want your own ChatGPT account back.** Remove the `model_provider` and `model` lines, save the file and open Codex again.

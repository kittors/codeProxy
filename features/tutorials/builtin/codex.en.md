# Codex on its own

Nothing else to install: you change one configuration file. When the models you can use change, you fetch the list again yourself.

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

## Fetch the list of models

This saves the models you can use to a file, so that Codex knows what it can offer. The command already contains your address and key. If it prints nothing, it worked.

::: tabs
== macOS
```bash
mkdir -p ~/.codex && curl -fsSL "{{base_url}}/codex/model-catalog" -H "Authorization: Bearer {{key}}" -o ~/.codex/relay-models.json
```
== Windows
Run this in PowerShell:

```powershell
mkdir -Force "$env:USERPROFILE\.codex" | Out-Null
Invoke-WebRequest -UseBasicParsing "{{base_url}}/codex/model-catalog" -Headers @{Authorization="Bearer {{key}}"} -OutFile "$env:USERPROFILE\.codex\relay-models.json"
```
== Linux
```bash
mkdir -p ~/.codex && curl -fsSL "{{base_url}}/codex/model-catalog" -H "Authorization: Bearer {{key}}" -o ~/.codex/relay-models.json
```
:::

## Open the configuration file

It is called `config.toml` and lives in the same `.codex` folder as the list.

::: tabs
== macOS
```bash
touch ~/.codex/config.toml && open -e ~/.codex/config.toml
```
== Windows
Answer Yes if it offers to create the file:

```powershell
notepad "$env:USERPROFILE\.codex\config.toml"
```
== Linux
```bash
nano ~/.codex/config.toml
```
:::

## Paste this into it

The address, the key and the model are already filled in for you. Copy it with the button at the top right, paste it and save.

```toml config.toml
model_provider = "relay"
model = "{{model}}"
model_catalog_json = "relay-models.json"

[model_providers.relay]
name = "{{site_name}}"
base_url = "{{base_url}}"
wire_api = "responses"
experimental_bearer_token = "{{key}}"
# Stay connected and send only what is new each turn, so long chats stay fast
supports_websockets = true
```

> [!NOTE] Is there something in the file already?
> The first three lines belong at the very top, before any `[section]`. If one of them is already there, change its value instead of adding a second one. Put the `[model_providers.relay]` part at the end.

> [!WARNING] This file holds your key
> Do not send it to anyone or commit it to a repository.

## Open Codex again

Codex reads its settings only when it starts, so quit it completely first.

::: tabs
== Desktop app
The name you entered at the bottom left means it is connected. You do not need to sign in to ChatGPT. Press the model name at the bottom right to see every model you can use.

![Your name for it at the bottom left, the models at the bottom right](builtin:direct-app)
== Command line
Go to your project folder, run `codex` and say what you want:

```bash
cd your-project
codex
```

![It reads the code, edits the files and runs the tests](builtin:direct-cli)

Type `/model` to change the model:

![/model lists the models you can use](builtin:direct-models)
:::

## If something goes wrong

**A new model is missing, or one you pick does not work.** The list is a copy from when you saved it. Run the command in step 2 again, then open Codex again.

**It says 401 or that the key is invalid.** Check that the `experimental_bearer_token` line is complete and has both quotation marks.

**You want your own ChatGPT account back.** Remove the first three lines, save the file and open Codex again.

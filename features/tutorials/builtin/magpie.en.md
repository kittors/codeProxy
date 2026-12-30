# Codex through magpie

magpie is a small free tool that keeps the address and the key for you. Once it is set up you pick models inside Codex, and one switch puts everything back.

---

## Install magpie

Skip this if you already have it.

::: tabs
== macOS
Open Terminal and paste this line:

```bash
curl -fsSL https://usemagpie.ai/install.sh | sh
```

If you would rather not use a terminal, download the app instead:

::: links
- [magpie website](https://usemagpie.ai) Choose macOS, for Apple silicon or Intel
:::
== Windows
::: links
- [magpie website](https://usemagpie.ai) Choose Windows, then run the installer
:::
== Linux
```bash
curl -fsSL https://usemagpie.ai/install.sh | sh
```
:::

## Install Codex

Take the desktop app or the command line, or both. They share one configuration, so you only set it up once.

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

## Add the address and the key to magpie

::: tabs
== In one step
Press the button below. Your browser asks whether to open magpie; say yes.

{{import:magpie}}

magpie shows this window with the address and the key filled in. Check them, then press Add. If nothing happens, switch to "By hand".

![Check the address, then press Add](builtin:magpie-import)
== By hand
Open magpie, go to Providers and press Custom provider. Fill it in as below, then press Add.

![Any name, the OpenAI Responses protocol, then the address and the key](builtin:magpie-form)

These are the two values:

```text Address
{{base_url}}
```

```text Key
{{key}}
```
:::

## Connect Codex

Go back to Agents in magpie and press **Codex** under Connect an agent.

![One press connects Codex](builtin:magpie-connect)

Once it is connected, choose the model Codex starts with on the right.

![Choose the default model from the list](builtin:magpie-models)

> [!IMPORTANT] Keep magpie running
> Codex sends its requests to magpie on your computer, and magpie sends them here. It stays in the menu bar or the taskbar; if you quit it, Codex cannot connect. To start it when you log in, run `magpie autostart on` in a terminal.

## Start using it

If Codex was already open, quit it completely and open it again. It reads its settings only when it starts.

::: tabs
== Desktop app
Press the model name at the bottom right of the message box. The list holds every model you can use.

![The ones marked "My Relay" come from here](builtin:app-models)

Choose a folder as the project and say what you want. Codex reads the code, edits the files and runs the tests.

![It lists the files it changed, and you can undo them](builtin:app-turn)
== Command line
Go to your project folder and run `codex`:

```bash
cd your-project
codex
```

Type `/model` to change the model.

![/model lists the models you can use](builtin:cli-models)

Tell it what to do in plain words.

![It reads the code, edits the files and runs the tests](builtin:cli-turn)
:::

## If something goes wrong

**Codex still shows the old models.** Quit Codex completely and open it again. On the command line, close every running `codex` first.

**It cannot connect to 127.0.0.1.** magpie is not running. Open it and try again.

**It says the key is invalid or the quota is used up.** Look at Usage on this site to see whether the key still exists and how much is left.

**You want your own ChatGPT account back.** Turn off the switch next to Codex on the Agents page of magpie. Your earlier settings come back as they were.

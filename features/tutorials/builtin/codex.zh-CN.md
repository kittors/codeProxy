# 直接配置 Codex

不装别的软件，改一个配置文件就能用。适合只用 Codex、平时不怎么换模型的人。

---

## 装 Codex

桌面客户端和命令行选一个就行，也可以都装。它们读的是同一个配置文件。

::: tabs
== 桌面客户端
官方现在把 Codex 放在 ChatGPT 桌面版里，装好后在左上角切到 Codex。

::: links
- [macOS（Apple 芯片）](https://persistent.oaistatic.com/codex-app-prod/Codex.dmg) DMG 安装包
- [Windows](https://get.microsoft.com/installer/download/9PLM9XGG6VKS?cid=website_cta_psi) 从微软应用商店安装
- [Linux（x64）](https://persistent.oaistatic.com/codex-app-prod/linux/deb/latest/chatgpt_amd64.deb) DEB 安装包
- [Linux（ARM）](https://persistent.oaistatic.com/codex-app-prod/linux/deb/latest/chatgpt_arm64.deb) DEB 安装包
:::
== 命令行
macOS 和 Linux：

```bash
curl -fsSL https://chatgpt.com/codex/install.sh | sh
```

Windows：

```powershell
powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex"
```

装了 Node.js 的，用 npm 也行：

```bash
npm install -g @openai/codex
```
:::

## 打开配置文件

文件叫 `config.toml`，在用户目录下的 `.codex` 文件夹里。没有就新建一个，下面的命令会一起做好。

::: tabs
== macOS
```bash
mkdir -p ~/.codex && touch ~/.codex/config.toml && open -e ~/.codex/config.toml
```
== Windows
在 PowerShell 里运行，问要不要新建时选「是」：

```powershell
mkdir -Force "$env:USERPROFILE\.codex" | Out-Null; notepad "$env:USERPROFILE\.codex\config.toml"
```
== Linux
```bash
mkdir -p ~/.codex && nano ~/.codex/config.toml
```
:::

## 把这一段贴进去

地址、Key 和模型都已经替你填好，点右上角复制，粘贴后保存。

```toml config.toml
model_provider = "relay"
model = "{{model}}"

[model_providers.relay]
name = "{{site_name}}"
base_url = "{{base_url}}"
wire_api = "responses"
experimental_bearer_token = "{{key}}"
```

> [!NOTE] 文件里本来就有内容？
> 最上面两行要放在文件的最前面，在所有 `[方括号]` 之前；已经有 `model` 或 `model_provider` 的，改成这里的值，不要写两遍。`[model_providers.relay]` 这一段加在最后。

> [!WARNING] 这个文件里有你的 Key
> 不要发给别人，也不要提交到代码仓库。

## 重新打开 Codex

Codex 只在启动时读一次配置，开着的先完全退出。

::: tabs
== 桌面客户端
左下角显示你填的名字、右下角是选好的模型，就说明接上了，不用登录 ChatGPT 账号。

![左下角的名字和右下角的模型](builtin:direct-app)
== 命令行
进到项目文件夹运行 `codex`，直接说要做什么：

```bash
cd 你的项目
codex
```

![它会先看代码，再改文件，最后跑测试](builtin:direct-cli)
:::

## 换模型

`/model` 和客户端菜单里列的是 Codex 自带的清单，不等于你能用的模型。要换的话，在这个网站的「可用模型」页复制模型名，改配置文件里 `model` 那一行，再重新打开 Codex。

经常换模型的，用「用 magpie 接入 Codex」那一篇更省事，模型能直接在 Codex 里选。

## 遇到问题

**提示 401 或 Key 无效。** 检查 `experimental_bearer_token` 那一行有没有复制完整，引号有没有少。

**提示模型不存在。** 你的 Key 用不了这个模型，换成「可用模型」页里有的。

**想换回自己的 ChatGPT 账号。** 删掉 `model_provider` 和 `model` 两行，保存后重新打开 Codex。

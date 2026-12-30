# 直接配置 Codex

不装别的软件，改一个配置文件就能用。以后能用的模型有变化，要自己重新取一次清单。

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

## 取一份模型清单

把你能用的模型存成一个文件，Codex 才知道有哪些可以选。命令里已经填好你的地址和 Key，运行完没有提示就是成功了。

::: tabs
== macOS
```bash
mkdir -p ~/.codex && curl -fsSL "{{base_url}}/codex/model-catalog" -H "Authorization: Bearer {{key}}" -o ~/.codex/relay-models.json
```
== Windows
在 PowerShell 里运行：

```powershell
mkdir -Force "$env:USERPROFILE\.codex" | Out-Null
Invoke-WebRequest -UseBasicParsing "{{base_url}}/codex/model-catalog" -Headers @{Authorization="Bearer {{key}}"} -OutFile "$env:USERPROFILE\.codex\relay-models.json"
```
== Linux
```bash
mkdir -p ~/.codex && curl -fsSL "{{base_url}}/codex/model-catalog" -H "Authorization: Bearer {{key}}" -o ~/.codex/relay-models.json
```
:::

## 打开配置文件

文件叫 `config.toml`，和刚才的清单放在同一个 `.codex` 文件夹里。

::: tabs
== macOS
```bash
touch ~/.codex/config.toml && open -e ~/.codex/config.toml
```
== Windows
问要不要新建时选「是」：

```powershell
notepad "$env:USERPROFILE\.codex\config.toml"
```
== Linux
```bash
nano ~/.codex/config.toml
```
:::

## 把这一段贴进去

地址、Key 和模型都已经替你填好，点右上角复制，粘贴后保存。

```toml config.toml
model_provider = "relay"
model = "{{model}}"
model_catalog_json = "relay-models.json"

[model_providers.relay]
name = "{{site_name}}"
base_url = "{{base_url}}"
wire_api = "responses"
experimental_bearer_token = "{{key}}"
# 一直连着，每一轮只发新增的内容，对话再长也不慢
supports_websockets = true
```

> [!NOTE] 文件里本来就有内容？
> 最上面三行要放在文件的最前面，在所有 `[方括号]` 之前；已经有同名的，改成这里的值，不要写两遍。`[model_providers.relay]` 这一段加在最后。

> [!WARNING] 这个文件里有你的 Key
> 不要发给别人，也不要提交到代码仓库。

## 重新打开 Codex

Codex 只在启动时读一次配置，开着的先完全退出。

::: tabs
== 桌面客户端
左下角显示你填的名字，就说明接上了，不用登录 ChatGPT 账号。点右下角的模型名，能用的模型都在里面。

![左下角是你填的名字，右下角可以换模型](builtin:direct-app)
== 命令行
进到项目文件夹运行 `codex`，直接说要做什么：

```bash
cd 你的项目
codex
```

![它会先看代码，再改文件，最后跑测试](builtin:direct-cli)

输入 `/model` 可以换模型：

![/model 里列出能用的模型](builtin:direct-models)
:::

## 遇到问题

**少了新出的模型，或者选了用不了。** 清单是当时存下来的。重新运行第 2 步的命令，再打开 Codex。

**提示 401 或 Key 无效。** 检查 `experimental_bearer_token` 那一行有没有复制完整，引号有没有少。

**想换回自己的 ChatGPT 账号。** 删掉最上面三行，保存后重新打开 Codex。

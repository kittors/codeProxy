# 用 magpie 接入 Codex

magpie 是一个免费的小工具，替你管好地址和 Key。装好以后在 Codex 里直接选模型，想换回去点一下就行。

---

## 装 magpie

装过的可以跳过这一步。

::: tabs
== macOS
打开「终端」，粘贴这一行：

```bash
curl -fsSL https://usemagpie.ai/install.sh | sh
```

不习惯用命令行的，到官网下载安装包：

::: links
- [magpie 官网](https://usemagpie.ai) 选 macOS，有 Apple 芯片和 Intel 两种
:::
== Windows
::: links
- [magpie 官网](https://usemagpie.ai) 选 Windows，下载后双击安装
:::
== Linux
```bash
curl -fsSL https://usemagpie.ai/install.sh | sh
```
:::

## 装 Codex

桌面客户端和命令行选一个就行，也可以都装。它们用同一份配置，配好一次两边都能用。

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

## 把地址和 Key 加进 magpie

::: tabs
== 一键添加
点下面的按钮，浏览器会问要不要打开 magpie，选「打开」。

{{import:magpie}}

magpie 会弹出这个框，地址和 Key 已经填好，核对一下再点「添加」。点了没反应的，换到旁边的「自己填」。

![核对地址，点「添加」](builtin:magpie-import)
== 自己填
打开 magpie，在「供应商」页点「自定义供应商」，照图填好再点「添加」。

![名称随意，协议选 OpenAI Responses，再填地址和 Key](builtin:magpie-form)

要填的两样在这里：

```text 地址
{{base_url}}
```

```text Key
{{key}}
```
:::

## 接上 Codex

回到 magpie 左侧的「Agent」页，在「接入一个 Agent」下面点 **Codex**。

![点一下 Codex 就接上了](builtin:magpie-connect)

接上以后，右边能选 Codex 默认用哪个模型。

![在下拉框里选默认模型](builtin:magpie-models)

> [!IMPORTANT] magpie 要一直开着
> Codex 的请求先交给本机的 magpie，再发到这里。它平时待在菜单栏或任务栏里，退出了 Codex 就连不上。想让它开机自动启动，在终端运行 `magpie autostart on`。

## 开始用

Codex 之前就开着的话，先完全退出再打开，它只在启动时读一次配置。

::: tabs
== 桌面客户端
点输入框右下角的模型名，列表里就是你能用的全部模型。

![后面写着「My Relay」的，就是从这里来的模型](builtin:app-models)

选一个文件夹当项目，说清楚要做什么，它会自己读代码、改文件、跑测试。

![改完会列出动了哪些文件，不满意可以撤销](builtin:app-turn)
== 命令行
进到你的项目文件夹，运行 `codex`：

```bash
cd 你的项目
codex
```

输入 `/model` 可以换模型。

![/model 里列出能用的模型](builtin:cli-models)

直接用平常说话的方式告诉它要做什么。

![它会先看代码，再改文件，最后跑测试](builtin:cli-turn)
:::

## 遇到问题

**Codex 里还是原来的模型。** 完全退出 Codex 再打开；用命令行的，关掉所有正在运行的 `codex` 再重新启动。

**提示连不上 127.0.0.1。** magpie 没在运行，打开它再试。

**提示 Key 无效，或者额度用完了。** 回到这个网站的「用量」页看看 Key 还在不在、额度还剩多少。

**想换回自己的 ChatGPT 账号。** 在 magpie 的「Agent」页关掉 Codex 右边的开关，之前的设置会原样恢复。

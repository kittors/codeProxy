# Codex без посредников

Ничего дополнительно ставить не нужно: достаточно изменить один файл настроек. Подойдёт, если вы работаете только в Codex и редко меняете модель.

---

## Установите Codex

Подойдёт приложение или командная строка, можно поставить и то и другое. Файл настроек у них один.

::: tabs
== Приложение
Теперь Codex входит в приложение ChatGPT. После установки переключитесь на Codex слева вверху.

::: links
- [macOS (Apple silicon)](https://persistent.oaistatic.com/codex-app-prod/Codex.dmg) Образ DMG
- [Windows](https://get.microsoft.com/installer/download/9PLM9XGG6VKS?cid=website_cta_psi) Из Microsoft Store
- [Linux (x64)](https://persistent.oaistatic.com/codex-app-prod/linux/deb/latest/chatgpt_amd64.deb) Пакет DEB
- [Linux (ARM)](https://persistent.oaistatic.com/codex-app-prod/linux/deb/latest/chatgpt_arm64.deb) Пакет DEB
:::
== Командная строка
macOS и Linux:

```bash
curl -fsSL https://chatgpt.com/codex/install.sh | sh
```

Windows:

```powershell
powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex"
```

Если установлен Node.js, подойдёт и npm:

```bash
npm install -g @openai/codex
```
:::

## Откройте файл настроек

Он называется `config.toml` и лежит в папке `.codex` домашнего каталога. Если его ещё нет, эти команды его создадут.

::: tabs
== macOS
```bash
mkdir -p ~/.codex && touch ~/.codex/config.toml && open -e ~/.codex/config.toml
```
== Windows
Выполните в PowerShell и согласитесь, если будет предложено создать файл:

```powershell
mkdir -Force "$env:USERPROFILE\.codex" | Out-Null; notepad "$env:USERPROFILE\.codex\config.toml"
```
== Linux
```bash
mkdir -p ~/.codex && nano ~/.codex/config.toml
```
:::

## Вставьте этот текст

Адрес, ключ и модель уже подставлены. Скопируйте кнопкой справа вверху, вставьте и сохраните файл.

```toml config.toml
model_provider = "relay"
model = "{{model}}"

[model_providers.relay]
name = "{{site_name}}"
base_url = "{{base_url}}"
wire_api = "responses"
experimental_bearer_token = "{{key}}"
```

> [!NOTE] В файле уже что-то есть?
> Первые две строки должны стоять в самом начале, до любых `[разделов]`. Если `model` или `model_provider` уже указаны, измените их значения, а не добавляйте вторую строку. Часть `[model_providers.relay]` вставьте в конец.

> [!WARNING] В этом файле ваш ключ
> Никому его не отправляйте и не добавляйте в репозиторий.

## Откройте Codex снова

Настройки Codex читает только при запуске, поэтому сначала полностью закройте его.

::: tabs
== Приложение
Имя слева внизу и модель справа внизу означают, что всё подключено. Входить в ChatGPT не нужно.

![Имя слева внизу и модель справа внизу](builtin:direct-app)
== Командная строка
Перейдите в папку проекта, запустите `codex` и опишите задачу:

```bash
cd ваш-проект
codex
```

![Он читает код, меняет файлы и запускает тесты](builtin:direct-cli)
:::

## Смена модели

`/model` и меню приложения показывают список, встроенный в Codex, а не модели, доступные вам. Чтобы сменить модель, скопируйте название на странице «Модели» этого сайта, впишите его в строку `model` и откройте Codex снова.

Если вы часто меняете модели, удобнее способ «Codex через magpie»: там они выбираются прямо в Codex.

## Если что-то не получается

**Пишет 401 или что ключ недействителен.** Проверьте, что строка `experimental_bearer_token` скопирована целиком и обе кавычки на месте.

**Пишет, что модели не существует.** Ваш ключ не может её использовать. Возьмите название со страницы «Модели» этого сайта.

**Нужно вернуть свою учётную запись ChatGPT.** Удалите строки `model_provider` и `model`, сохраните файл и откройте Codex снова.

# Codex без посредников

Ничего дополнительно ставить не нужно: достаточно изменить один файл настроек. Если набор доступных моделей изменится, список придётся скачать заново.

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

## Скачайте список моделей

Команда сохранит доступные вам модели в файл, чтобы Codex знал, что предлагать. Адрес и ключ уже подставлены. Если она ничего не вывела, всё получилось.

::: tabs
== macOS
```bash
mkdir -p ~/.codex && curl -fsSL "{{base_url}}/codex/model-catalog" -H "Authorization: Bearer {{key}}" -o ~/.codex/relay-models.json
```
== Windows
Выполните в PowerShell:

```powershell
mkdir -Force "$env:USERPROFILE\.codex" | Out-Null
Invoke-WebRequest -UseBasicParsing "{{base_url}}/codex/model-catalog" -Headers @{Authorization="Bearer {{key}}"} -OutFile "$env:USERPROFILE\.codex\relay-models.json"
```
== Linux
```bash
mkdir -p ~/.codex && curl -fsSL "{{base_url}}/codex/model-catalog" -H "Authorization: Bearer {{key}}" -o ~/.codex/relay-models.json
```
:::

## Откройте файл настроек

Он называется `config.toml` и лежит в той же папке `.codex`, что и список.

::: tabs
== macOS
```bash
touch ~/.codex/config.toml && open -e ~/.codex/config.toml
```
== Windows
Согласитесь, если будет предложено создать файл:

```powershell
notepad "$env:USERPROFILE\.codex\config.toml"
```
== Linux
```bash
nano ~/.codex/config.toml
```
:::

## Вставьте этот текст

Адрес, ключ и модель уже подставлены. Скопируйте кнопкой справа вверху, вставьте и сохраните файл.

```toml config.toml
model_provider = "relay"
model = "{{model}}"
model_catalog_json = "relay-models.json"

[model_providers.relay]
name = "{{site_name}}"
base_url = "{{base_url}}"
wire_api = "responses"
experimental_bearer_token = "{{key}}"
# Держать соединение и отправлять только новое, чтобы длинные беседы не тормозили
supports_websockets = true
```

> [!NOTE] В файле уже что-то есть?
> Первые три строки должны стоять в самом начале, до любых `[разделов]`. Если какая-то из них уже есть, измените её значение, а не добавляйте вторую. Часть `[model_providers.relay]` вставьте в конец.

> [!WARNING] В этом файле ваш ключ
> Никому его не отправляйте и не добавляйте в репозиторий.

## Откройте Codex снова

Настройки Codex читает только при запуске, поэтому сначала полностью закройте его.

::: tabs
== Приложение
Имя слева внизу означает, что всё подключено. Входить в ChatGPT не нужно. Нажмите на название модели справа внизу, чтобы увидеть все доступные модели.

![Слева внизу имя подключения, справа внизу выбор модели](builtin:direct-app)
== Командная строка
Перейдите в папку проекта, запустите `codex` и опишите задачу:

```bash
cd ваш-проект
codex
```

![Он читает код, меняет файлы и запускает тесты](builtin:direct-cli)

Чтобы сменить модель, введите `/model`:

![/model показывает доступные модели](builtin:direct-models)
:::

## Если что-то не получается

**Нет новой модели или выбранная не работает.** Список — это копия на момент скачивания. Выполните команду из шага 2 ещё раз и снова откройте Codex.

**Пишет 401 или что ключ недействителен.** Проверьте, что строка `experimental_bearer_token` скопирована целиком и обе кавычки на месте.

**Нужно вернуть свою учётную запись ChatGPT.** Удалите первые три строки, сохраните файл и откройте Codex снова.

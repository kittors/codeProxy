# Codex через magpie

magpie — небольшая бесплатная программа, которая хранит адрес и ключ за вас. После настройки модели выбираются прямо в Codex, а вернуть всё как было можно одним переключателем.

---

## Установите magpie

Если программа уже стоит, пропустите этот шаг.

::: tabs
== macOS
Откройте «Терминал» и вставьте строку:

```bash
curl -fsSL https://usemagpie.ai/install.sh | sh
```

Если терминал вам неудобен, скачайте приложение:

::: links
- [Сайт magpie](https://usemagpie.ai) Выберите macOS: есть версии для Apple silicon и Intel
:::
== Windows
::: links
- [Сайт magpie](https://usemagpie.ai) Выберите Windows и запустите установщик
:::
== Linux
```bash
curl -fsSL https://usemagpie.ai/install.sh | sh
```
:::

## Установите Codex

Подойдёт приложение или командная строка, можно поставить и то и другое. Настройки у них общие, поэтому настроить нужно один раз.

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

## Добавьте адрес и ключ в magpie

::: tabs
== Одним нажатием
Нажмите кнопку ниже. Браузер спросит, открыть ли magpie, — согласитесь.

{{import:magpie}}

magpie покажет это окно: адрес и ключ уже заполнены. Проверьте их и нажмите «Add». Если ничего не произошло, переключитесь на «Вручную».

![Проверьте адрес и нажмите «Add»](builtin:magpie-import)
== Вручную
Откройте magpie, перейдите в «Providers» и нажмите «Custom provider». Заполните поля как на картинке и нажмите «Add».

![Любое имя, протокол OpenAI Responses, затем адрес и ключ](builtin:magpie-form)

Вот эти два значения:

```text Адрес
{{base_url}}
```

```text Ключ
{{key}}
```
:::

## Подключите Codex

Вернитесь в magpie на страницу «Agents» и нажмите **Codex** в разделе «Connect an agent».

![Одно нажатие — и Codex подключён](builtin:magpie-connect)

После подключения справа можно выбрать модель, с которой Codex начинает работу.

![Выберите модель по умолчанию из списка](builtin:magpie-models)

> [!IMPORTANT] magpie должен быть запущен
> Codex отправляет запросы программе magpie на вашем компьютере, а она — сюда. Она живёт в строке меню или на панели задач; если её закрыть, Codex не подключится. Чтобы она запускалась при входе в систему, выполните в терминале `magpie autostart on`.

## Начните работу

Если Codex уже был открыт, полностью закройте его и откройте снова: настройки он читает только при запуске.

::: tabs
== Приложение
Нажмите на название модели справа внизу поля ввода. В списке все доступные вам модели.

![Модели с пометкой «My Relay» приходят отсюда](builtin:app-models)

Выберите папку проекта и опишите задачу. Codex сам прочитает код, изменит файлы и запустит тесты.

![Он покажет изменённые файлы, и правки можно отменить](builtin:app-turn)
== Командная строка
Перейдите в папку проекта и запустите `codex`:

```bash
cd ваш-проект
codex
```

Чтобы сменить модель, введите `/model`.

![/model показывает доступные модели](builtin:cli-models)

Опишите задачу обычными словами.

![Он читает код, меняет файлы и запускает тесты](builtin:cli-turn)
:::

## Если что-то не получается

**В Codex прежние модели.** Полностью закройте Codex и откройте снова. В командной строке сначала завершите все запущенные `codex`.

**Нет соединения с 127.0.0.1.** magpie не запущен. Откройте его и попробуйте ещё раз.

**Пишет, что ключ недействителен или квота исчерпана.** Посмотрите на странице «Расход» этого сайта, существует ли ключ и сколько осталось.

**Нужно вернуть свою учётную запись ChatGPT.** В magpie на странице «Agents» выключите переключатель рядом с Codex. Прежние настройки вернутся без изменений.

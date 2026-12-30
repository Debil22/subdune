# Subdune

**Subdune** — Android-приложение для контроля подписок и регулярных списаний: календарь платежей, суммы за месяц и год, напоминания о продлении и конце пробного периода, список «давно не пользовался» и расчёт потенциальной экономии.

Интерфейс написан на чистом JavaScript (ES-модули), Android-оболочка — Capacitor 7. Данные хранятся локально на устройстве; интернет нужен только для обновления курсов валют.

![Главный экран Subdune](docs/screenshots/dashboard.png)

## Возможности

- обзор активных подписок, расходов за месяц и год;
- календарь предстоящих платежей;
- напоминания о продлении и окончании пробного периода;
- отметки использования и список кандидатов на отмену;
- расчёт экономии и пересчёт в выбранную валюту;
- экспорт и импорт данных в JSON;
- локальное хранение без аккаунта и облачной синхронизации.

## Стек

| Слой | Технологии |
| --- | --- |
| UI | Vanilla JS, ES-модули, CSS, `<dialog>` |
| Сборка web | Vite 8 (`target: es2019`, `cssTarget: chrome87`) |
| Android | Capacitor 7.6.10, Gradle 8.11.1, Android Gradle Plugin 8.7.2 |
| Android SDK | minSdk 23, compileSdk/targetSdk 35 |
| Уведомления | `@capacitor/local-notifications` (Android), Notification API (браузер) |
| Курсы валют | open.er-api.com + exchangerate-api.com, кэш и офлайн-снимок |
| Файлы | `@capacitor/filesystem`, `@capacitor/share` |
| Хранение | `localStorage` внутри WebView, ключ `subdune:state:v1` |
| Тесты | `node:test` (без браузера), 36 тестов |

## Требования

- Node.js 20.19+ и npm;
- JDK 21 (Capacitor 7.6 компилирует Android-модули под Java 21);
- Android SDK: `platforms;android-35`, `build-tools;35.0.0`, `platform-tools`;
- для установки на устройство — ADB и включённая USB-отладка.

## Быстрый старт (web)

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # 36 тестов чистой логики
npm run build        # production-сборка в dist/
```

В пустом приложении нажмите **«Загрузить пример»** — появятся демо-подписки.

## Сборка Android

Укажите JDK 21 и путь к Android SDK. Файл `android/local.properties` не коммитится.

```bash
export JAVA_HOME=/path/to/jdk-21
export ANDROID_HOME=/path/to/android-sdk
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"
printf 'sdk.dir=%s\n' "$ANDROID_HOME" > android/local.properties

npm run cap:sync     # сборка web + копирование dist/ и плагинов в android/
cd android
./gradlew assembleDebug
./gradlew assembleRelease
```

Готовые APK:

- `android/app/build/outputs/apk/debug/app-debug.apk`
- `android/app/build/outputs/apk/release/app-release.apk`

### Подпись release-сборки

Release подписывается, если рядом с `android/settings.gradle` есть **неотслеживаемый git** файл `keystore.properties`:

```properties
storeFile=/absolute/path/to/subdune-release.jks
storePassword=change-me
keyAlias=subdune
keyPassword=change-me
```

`storeFile` может быть абсолютным путём или путём относительно `android/app`. Без `keystore.properties` команда `assembleRelease` создаёт неподписанный APK. Keystore и пароли в репозиторий не добавляются.

Debug- и release-сборки имеют одинаковый `applicationId` (`com.subdune.app`) и разные ключи подписи, поэтому перед переключением между ними приложение нужно удалить с устройства.

### Установка на устройство

```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
# или
adb install -r android/app/build/outputs/apk/release/app-release.apk
```

Проверка запуска и логов:

```bash
adb shell am start -n com.subdune.app/.MainActivity
adb logcat -s Capacitor/Console:V Capacitor:V
```

## Скриншоты

| Подписки | Календарь | Экономия | Настройки |
| --- | --- | --- | --- |
| [subscriptions.png](docs/screenshots/subscriptions.png) | [calendar.png](docs/screenshots/calendar.png) | [savings.png](docs/screenshots/savings.png) | [settings.png](docs/screenshots/settings.png) |

Скриншоты сделаны на реальном устройстве Samsung SM-A510F (LineageOS 17.1, Android 10).

## Структура проекта

```text
.
├── index.html              # точка входа web-части
├── css/styles.css
├── js/
│   ├── app.js              # маршрутизация и связывание модулей
│   ├── store.js            # состояние и localStorage
│   ├── billing.js          # расчёты платежей и экономии
│   ├── insights.js
│   ├── reminders.js
│   ├── platform/           # Capacitor: файлы, уведомления
│   ├── ui/                 # экраны и компоненты
│   └── utils/
├── tests/                  # node:test
├── android/                # Capacitor Android-проект
│   └── app/src/main/java/com/subdune/app/MainActivity.java
├── docs/screenshots/
├── capacitor.config.json
└── vite.config.js
```

## Лицензия

[MIT](LICENSE)

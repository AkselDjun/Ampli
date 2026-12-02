# Журнал изменений

## Не выпущено

- Исправлены ошибки вёрстки после редизайна на всех экранах (#131)
- Новая версия сразу публикуется на сайте после релиза, журнал изменений собирается по заголовкам PR
- Обновлены зависимости (#128, #129, #130)

## 0.4.0 (2026-11-30)

- Убран режим «Выбрать» из списка групп (#123)
- Меню открываются поверх вкладок и внутри экрана, слои только из токенов (#122)
- Полный редизайн интерфейса под макет «GitHub × Telegram» (#121)
- Новый макет: шапка, список групп, этапы проекта, заметки и горячие клавиши (#120)
- Убрана кнопка «Найти» из шапки (#119)
- Общий бюджет сборки 350 kB: починка проверки размера на main (#118)
- Карточка группы грузится отдельно от первого экрана (#117)
- Лист сборки щитка: ряды, гребёнки, шины N и PE, подключение групп (#116)
- Объединение текущего дизайна с iOS-стилем (#114)
- Журнал ошибок на устройстве и «Сообщить о проблеме» (#115)
- Замок на устройстве: пароль, код восстановления и шифрование проектов и фото (#113)
- Ссылка на проект и паспорт по паролю (#111)
- Шифрование файла проекта и резервной копии по паролю (#110)
- Обновлены зависимости (#106, #107, #108, #109)

## 0.3.1 (2026-11-23)

- Компактнее интерфейс: вторичный текст в подсказках, тосты для тихих действий (#105)
- Голосовой ввод убран полностью, QR-коды на ссылки и в печатный паспорт возвращены (#101)
- Обновлены зависимости (#102)

## 0.3.0 (2026-11-16)

- fix/main-ci-failure (#100)
- feature/auto-room-grouping (#99)
- fix/keep-deleted-projects-deleted (#98)
- refactor/app-controllers-and-explicit-targets (#97)
- feature/smart-room-grouping (#96)
- refactor/shared-form-fields (#95)
- feature/sheet-deep-links-and-landscape (#94)
- fix/interface-quick-fixes (#89)
- Скиллы проекта для e2e-тестов и поиска багов (#90)
- Norm checks, contactor in estimate and UI polish wave (#88)
- Document skills to use in project work rules (#87)
- fix/hide-empty-group-extras-section (#86)
- feature/compact-phone-home (#85)
- fix/estimate-total-without-prices (#84)
- style/dark-theme-selected-segment (#83)
- fix/shop-link-color-and-header-status (#82)
- fix/advice-bar-uses-warning-color (#81)
- fix/measurement-fields-look-editable (#80)
- fix/hud-input-cell-clipping (#79)
- fix/power-advisor-overflow (#78)
- fix/desktop-group-list-header-wrap (#77)
- style/warn-color-apart-from-phase-l1 (#76)
- fix/toast-sticks-on-touch (#75)
- fix/mobile-editor-header-and-segment-wrap (#74)
- refactor/unify-panel-and-measurement-dialogs (#73)
- fix/mobile-short-screens-panel-mode (#71)
- fix/mobile-group-list-and-measure-fields (#70)
- fix/mobile-touch-targets (#69)
- fix/mobile-editor-header-overflow (#68)
- fix/mobile-segmented-long-labels (#67)
- feature/replace-app-fonts (#72)
- chore/no-comments-in-source (#66)
- fix/toast-actions-on-narrow-phones (#65)
- fix/warn-10ma-rcd-above-40a (#64)
- fix/reopen-closed-project-database (#63)
- fix/lazy-chunk-load-errors (#62)
- fix/spd-type-in-house-documents (#61)
- fix/editor-quantity-stepper-narrow-phones (#60)
- Бюджет первого экрана, миграции схемы, зарядка электромобиля и голосовой ввод (#59)
- Обучение: частный дом, укладка в мощность, карта проводки и смета в трёх вариантах (#58)
- Интеграционные тесты: импорт, ссылки, хранилище, документы (#57)
- Обновить README и скриншоты под текущие возможности (#56)
- Проверка полей ввода по реальным границам (#55)
- Уложиться в выделенную мощность: реле приоритета нагрузки и советник (#52)
- Карта скрытой проводки по фото стен (#53)
- Split styles by screen with cascade layers and named breakpoints (#54)
- Проверять импортируемые проекты и ограничить загружаемые файлы (#51)
- Смета в трёх вариантах на выбор клиента (#50)
- Бюджет сборки: первый экран отдельно от ленивых чанков (#49)
- Одно поле «Помещение» вместо «Помещение» и «Где находится» (#48)
- Карточка группы по частоте использования и единый формат полей ввода (#47)
- Разгрузка интерфейса и подсказки для телефона (#46)
- Добавить PROJECT_CONTEXT.md с контекстом проекта (#45)
- Починить main: тесты под новую сигнатуру mkLine и лимит сборки 290 kB (#44)
- Режим «Частный дом»: ввод СИП, PEN, заземление, УЗИП 1+2, улица, котёл (#43)
- Интерфейс: шапка на телефоне, перенумерация групп, ввод замеров на щитке (#42)
- Fix RCD jump at 32 A, add breaker margin, appliance cos and simultaneity (#41)
- Redesign onboarding: chapters, anchored hints, resume and first project (#40)
- dependabot/npm_and_yarn/test-43e562a727 (#39)

## 0.2.3 (2026-11-09)

- refactor: establish typed application boundaries (#38)
- feat: guide onboarding through live application views (#37)
- test: cover browser data integrity workflows (#36)
- feat: add progressive first-run onboarding (#35)
- Проверять архив до восстановления и уточнить расчётные основания (#34)
- Защитить проекты от потери данных и исправить экспорт и состояния UI (#33)

## 0.2.2 (2026-11-06)

- Set version to 0.2.1 and release every Monday (#32)

## 0.2.1 (2026-11-06)

- Нумерация версий переведена на 0.x: продукт ещё не достиг MVP, прежние 2.0.0 и 2.1.0 стали 0.1.0 и 0.2.0
- Store projects in IndexedDB, one record per project (#29)
- Protect stored projects with persistent storage and weekly backups (#30)
- Redesign README (#31)

## 0.2.0 (2026-11-06)

- perf/e2e-budgets-lighthouse (#28)
- Use one font family, preload the Cyrillic file and speed up browser install in CI (#27)
- Norm reference tests, accessibility scan, code splitting, CSP and releases (#26)

## 0.1.0 (2026-11-05)

- Эталонные тесты расчёта по нормам РБ и проверка свойств расчёта на случайных проектах
- Версия приложения и редакция норм в каждом отчёте и файле проекта
- Автопроверка доступности (axe) в обеих темах, подписи кнопок совпадают с видимым текстом
- Редко нужные окна загружаются по требованию, React в отдельном кэшируемом файле
- Политика безопасности контента и ограничение размера ссылок на проект
- Общие компоненты Button, IconButton и Field (#25)
- Переключатель темы: как в системе, светлая или тёмная (#24)
- Токены дизайн-системы в одном файле, без голых цветов в стилях (#23)
- CI на каждый пул-реквест, деплой после проверок, бюджет размера сборки (#14)

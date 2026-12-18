import { TOUR_CHAPTER, TOUR_SCENE } from './model';
import type { OnboardingChapter, OnboardingStep } from './model';

export const ONBOARDING_CHAPTERS: readonly OnboardingChapter[] = [
  { id: TOUR_CHAPTER.DESIGN, title: 'Расчёт', text: 'Новый проект, группы, ввод и выделенная мощность' },
  { id: TOUR_CHAPTER.BUILD, title: 'Монтаж', text: 'Черновой обход, щиток с замерами и приёмка' },
  { id: TOUR_CHAPTER.HANDOVER, title: 'Документы', text: 'Схема, смета, ваши реквизиты и обмен' }
];

export const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  {
    id: 'summary',
    chapter: TOUR_CHAPTER.DESIGN,
    scene: TOUR_SCENE.HOME,
    icon: 'summary',
    title: 'Главное всегда на виду',
    text: 'Сводка показывает этап и следующий шаг, мощность, ток ввода и проверки. Такая же полоса итога стоит сверху в «Смете», «Проверках» и «Замерах».',
    tip: 'Нажмите на мощность, чтобы открыть параметры сети.',
    touch: { tip: 'Нажмите на итоги, чтобы открыть параметры сети.' },
    targets: ['[data-tour="summary"]']
  },
  {
    id: 'group',
    chapter: TOUR_CHAPTER.DESIGN,
    scene: TOUR_SCENE.HOME,
    icon: 'group',
    title: 'Группа — это одна линия от щитка',
    text: 'Свет, розетки или мощный прибор. Справа ток и значок: норма, совет или нарушение. Новая группа сама берёт помещение и длину соседней.',
    tip: 'Наведите на группу: справа появятся кнопки «Копировать» и «Удалить».',
    touch: { tip: 'Смахните группу вправо, чтобы скопировать, или влево, чтобы удалить.' },
    fresh: true,
    targets: ['[data-tour="group"]', '.rows .row-wrap']
  },
  {
    id: 'editor',
    chapter: TOUR_CHAPTER.DESIGN,
    scene: TOUR_SCENE.EDITOR,
    icon: 'editor',
    title: 'Впишите приборы — остальное посчитает Ampli',
    text: 'Сверху ток, автомат, сечение и потеря напряжения, под ними замечания. Для насоса или компрессора на кривой B Ampli предложит кривую C.',
    tip: 'Свой автомат и то, что уже стоит, задаются в «Аппарате» и «Дополнительно».',
    fresh: true,
    targets: ['#editor .ed-res', '[aria-label="Редактор группы"]']
  },
  {
    id: 'network',
    chapter: TOUR_CHAPTER.DESIGN,
    scene: TOUR_SCENE.NETWORK,
    icon: 'network',
    title: 'Квартира или частный дом',
    text: 'Выберите объект и фазы: для дома Ampli добавит ввод СИП, разделение PEN и УЗИП. Если мощности не хватит, ниже появятся советы, например реле приоритета.',
    tip: 'При реконструкции отметьте корпус и вводной, которые остаются.',
    targets: ['[data-tour-view="network"] [data-tour="object"]', '[data-tour-view="network"]']
  },
  {
    id: 'rooms',
    chapter: TOUR_CHAPTER.DESIGN,
    scene: TOUR_SCENE.ROOMS,
    icon: 'rooms',
    title: 'Быстрый старт по планировке или комнатам',
    text: 'В новом проекте приложите фото планировки: Ampli прочтёт подписи помещений и соберёт группы. Или отметьте комнаты и крупные приборы здесь.',
    tip: 'Цену по площади до выезда прикинет «Прикинуть цену» в «Инструментах» или «Ещё».',
    fresh: true,
    targets: ['[data-tour-view="rooms"] .chips', '[data-tour-view="rooms"]']
  },
  {
    id: 'walk',
    chapter: TOUR_CHAPTER.BUILD,
    scene: TOUR_SCENE.WALK,
    icon: 'walk',
    title: 'Черновой обход с заказчиком',
    text: 'До штукатурки пройдите с заказчиком помещения и отметьте каждую точку: на месте или перенести. Переносы попадут в дополнительные работы.',
    tip: 'Фото стен с трассами в карточке группы станут картой проводки.',
    fresh: true,
    hint: 'walk',
    targets: ['[data-tour-view="work"] .ks-page > .ks', '[data-tour-view="work"] .ks-page', '[data-tour-view="work"]'],
    compactTargets: ['[data-tour-view="work"] .walk-list > li:first-child', '[data-tour-view="work"] .ks-page > .ks']
  },
  {
    id: 'panel',
    chapter: TOUR_CHAPTER.BUILD,
    scene: TOUR_SCENE.PANEL,
    icon: 'panel',
    title: 'Щиток: состав, сборка и замеры',
    text: 'На корпусе аппарата видна отключающая способность. В «Сборке» монтажная схема и шаги, в «Замерах» нажмите на автомат и запишите результаты.',
    tip: 'Цвет рычажка: зелёный соответствует, красный нет, серый ещё не измерено.',
    fresh: true,
    hint: 'steps',
    targets: ['[data-tour-view="panel"] .pmb-dev.sel', '[data-tour-view="panel"] .pmb-box', '[data-tour-view="panel"]'],
    compactTargets: ['[data-tour-view="panel"] .pmb-dev.sel', '[data-tour-view="panel"] .pmb-box']
  },
  {
    id: 'work',
    chapter: TOUR_CHAPTER.BUILD,
    scene: TOUR_SCENE.WORK,
    icon: 'work',
    title: 'Приёмка и документы',
    text: '«Проверки» держат обход и чек-лист, «Документы» печатают комплект. Даты работ в актах ставятся сами по этапу, а перед печатью Ampli покажет, что не заполнено.',
    tip: 'В «Документах» подписи на экране, наклейки и повторная проверка.',
    fresh: true,
    targets: ['[data-tour-view="work"] .tabbar', '[data-tour-view="work"]']
  },
  {
    id: 'report',
    chapter: TOUR_CHAPTER.HANDOVER,
    scene: TOUR_SCENE.REPORT,
    icon: 'report',
    title: 'Схема А3 и расчёт',
    text: 'Однолинейная схема собирается сама и печатается листом А3 по ГОСТ 21.613. Во вкладке «Расчёт» таблица групп и основания расчёта.',
    tip: 'Смета теперь отдельный раздел, её вкладка рядом с «Приёмкой».',
    fresh: true,
    targets: ['[data-tour-view="work"] .tabbar', '[data-tour-view="work"]']
  },
  {
    id: 'tiers',
    chapter: TOUR_CHAPTER.HANDOVER,
    scene: TOUR_SCENE.ESTIMATE,
    icon: 'tiers',
    title: 'Смета, которую клиент согласует сам',
    text: 'Ориентировочные цены заполнят пустые поля. Клиент выберет по ссылке Базовый, Надёжный или Максимум, а изменения после сметы подпишет на экране.',
    tip: 'Включите «Ориентировочные цены для пустых полей» в начале сметы.',
    fresh: true,
    hint: 'estimate',
    targets: ['[data-tour-view="estimate"] .tier-set .tier-on', '[data-tour-view="estimate"]']
  },
  {
    id: 'me',
    chapter: TOUR_CHAPTER.HANDOVER,
    scene: TOUR_SCENE.HOME,
    icon: 'me',
    title: 'Ваши реквизиты в каждом документе',
    text: 'Кружок с инициалами в шапке открывает «Мои данные». Реквизиты, подпись, печать и приборы с поверкой сами попадут в акты и протокол.',
    tip: 'Точка на кружке: основные реквизиты ещё не заполнены.',
    fresh: true,
    hint: 'library',
    targets: ['.appbar .ab-me', '.appbar']
  },
  {
    id: 'projects',
    chapter: TOUR_CHAPTER.HANDOVER,
    scene: TOUR_SCENE.PROJECTS,
    icon: 'projects',
    title: 'Проекты и резервные копии',
    text: 'Ведите несколько объектов в одном списке. Любой проект отправляется из его карточки ссылкой, QR-кодом или файлом. Данные хранятся только на этом устройстве.',
    tip: 'Раз в неделю сохраняйте резервную копию через «Файл и примеры».',
    targets: ['[data-tour-view="projects"] .pjh-kpis', '[data-tour-view="projects"]']
  }
];

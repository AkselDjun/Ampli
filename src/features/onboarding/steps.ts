import { TOUR_CHAPTER, TOUR_SCENE } from './model';
import type { OnboardingChapter, OnboardingStep } from './model';

export const ONBOARDING_CHAPTERS: readonly OnboardingChapter[] = [
  { id: TOUR_CHAPTER.DESIGN, title: 'Расчёт', text: 'Новый проект, группы, ввод и выделенная мощность' },
  { id: TOUR_CHAPTER.BUILD, title: 'Монтаж', text: 'Щиток, карта скрытой проводки и приёмка' },
  { id: TOUR_CHAPTER.HANDOVER, title: 'Документы', text: 'Схема, смета с согласованием и обмен' }
];

export const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  {
    id: 'summary',
    chapter: TOUR_CHAPTER.DESIGN,
    scene: TOUR_SCENE.HOME,
    icon: 'summary',
    title: 'Главное всегда на виду',
    text: 'Итоги показывают расчётную мощность, ток ввода и вводной автомат. Полоса внизу — сколько занято от выделенной мощности.',
    tip: 'Нажмите на полосу выделенной мощности, чтобы открыть параметры сети.',
    touch: { tip: 'Нажмите на итоги, чтобы открыть параметры сети.' },
    targets: ['[data-tour="summary"]', '.ov-sum']
  },
  {
    id: 'group',
    chapter: TOUR_CHAPTER.DESIGN,
    scene: TOUR_SCENE.HOME,
    icon: 'group',
    title: 'Группа — это одна линия от щитка',
    text: 'Свет, розетки или мощный прибор. Под названием автомат и сечение, которые подобрал Ampli, справа ток и значок: норма, совет или нарушение.',
    tip: 'Наведите на группу: справа появятся кнопки «Копировать» и «Удалить».',
    touch: { tip: 'Смахните группу вправо, чтобы скопировать, или влево, чтобы удалить.' },
    targets: ['[data-tour="group"]', '.rows .row-wrap']
  },
  {
    id: 'editor',
    chapter: TOUR_CHAPTER.DESIGN,
    scene: TOUR_SCENE.EDITOR,
    icon: 'editor',
    title: 'Впишите приборы — остальное посчитает Ampli',
    text: 'Сверху ток, автомат, сечение и потеря напряжения, под ними замечания. Ниже тип, длина, помещение и приборы. Всё пересчитывается сразу.',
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
    text: 'Выберите объект и число фаз. Для дома Ampli добавит ввод СИП, разделение PEN и УЗИП. При реконструкции отметьте корпус и вводной, которые остаются.',
    fresh: true,
    targets: ['[data-tour-view="network"] [data-tour="object"]', '[data-tour-view="network"]']
  },
  {
    id: 'fit',
    chapter: TOUR_CHAPTER.DESIGN,
    scene: TOUR_SCENE.NETWORK,
    icon: 'fit',
    title: 'Уложиться в выделенную мощность',
    text: 'Если расчётная мощность больше выделенной, Ampli предложит выход: ограничить зарядку электромобиля, реле приоритета, три фазы или больше мощности.',
    tip: 'Советы появятся под этим полем, как только мощности не хватит.',
    targets: ['[data-tour-view="network"] .pfit', '[data-tour-view="network"] [data-tour="alloc"]', '[data-tour-view="network"]']
  },
  {
    id: 'rooms',
    chapter: TOUR_CHAPTER.DESIGN,
    scene: TOUR_SCENE.ROOMS,
    icon: 'rooms',
    title: 'Быстрый старт по планировке или комнатам',
    text: 'В новом проекте приложите фото планировки: Ampli прочтёт подписи помещений и соберёт группы. Или отметьте комнаты и крупные приборы здесь.',
    fresh: true,
    targets: ['[data-tour-view="rooms"] .chips', '[data-tour-view="rooms"]']
  },
  {
    id: 'panel',
    chapter: TOUR_CHAPTER.BUILD,
    scene: TOUR_SCENE.PANEL,
    icon: 'panel',
    title: 'Щиток как настоящий',
    text: 'Аппараты стоят по рядам, как на DIN-рейке. Нажмите на автомат, чтобы записать замеры. Во вкладке «Щиток» видно, что отключится при срабатывании.',
    tip: 'Цвет рычажка: зелёный соответствует, красный нет, серый ещё не измерено.',
    fresh: true,
    targets: ['[data-tour-view="work"] .pmb-dev.sel', '[data-tour-view="work"] .pmb-box', '[data-tour-view="work"]'],
    compactTargets: ['[data-tour-view="work"] .pmb-dev.sel', '[data-tour-view="work"] .pmb-box']
  },
  {
    id: 'wiring',
    chapter: TOUR_CHAPTER.BUILD,
    scene: TOUR_SCENE.WIRING,
    icon: 'wiring',
    title: 'Карта скрытой проводки',
    text: 'В «Замерах и фото» сфотографируйте стену до штукатурки, отметьте фото как «Стена» и нарисуйте трассы кабелей. Владелец получит карту в PDF.',
    tip: 'Так через год никто не попадёт сверлом в кабель.',
    targets: ['#editor .meas', '[aria-label="Редактор группы"]']
  },
  {
    id: 'work',
    chapter: TOUR_CHAPTER.BUILD,
    scene: TOUR_SCENE.WORK,
    icon: 'work',
    title: 'Приёмка и документы',
    text: 'Чек-лист по разделам, замеры по каждой группе и документы. Перед печатью Ampli покажет, что не заполнено, а заказчик распишется прямо на экране.',
    tip: 'В «Документах» есть наклейки для ленточного принтера и повторная проверка.',
    fresh: true,
    targets: ['[data-tour-view="work"] .tabbar', '[data-tour-view="work"]']
  },
  {
    id: 'report',
    chapter: TOUR_CHAPTER.HANDOVER,
    scene: TOUR_SCENE.REPORT,
    icon: 'report',
    title: 'Схема, сборка и смета',
    text: 'Однолинейная схема, лист сборки с монтажной схемой, спецификация и смета собираются сами. Распечатайте их или сохраните в PDF для заказчика.',
    targets: ['[data-tour-view="report"] .tabbar', '[data-tour-view="report"]']
  },
  {
    id: 'tiers',
    chapter: TOUR_CHAPTER.HANDOVER,
    scene: TOUR_SCENE.ESTIMATE,
    icon: 'tiers',
    title: 'Смета, которую клиент согласует сам',
    text: 'Клиент откроет ссылку, выберет Базовый, Надёжный или Максимум и уберёт позиции «По выбору клиента». Согласование вы запишете в проект одной кнопкой.',
    tip: 'Отметьте «Показывать варианты в ссылке для клиента» и задайте наценки.',
    fresh: true,
    targets: ['[data-tour-view="report"] .tier-set .tier-on', '[data-tour-view="report"]']
  },
  {
    id: 'projects',
    chapter: TOUR_CHAPTER.HANDOVER,
    scene: TOUR_SCENE.PROJECTS,
    icon: 'projects',
    title: 'Проекты и резервные копии',
    text: 'Ведите несколько объектов, отправляйте проект ссылкой, QR-кодом или файлом, при желании под паролем. Данные хранятся только на этом устройстве.',
    tip: 'Раз в неделю сохраняйте резервную копию в файл.',
    targets: ['[data-tour-view="projects"] .tabbar', '[data-tour-view="projects"]']
  }
];

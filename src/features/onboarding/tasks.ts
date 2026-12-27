import { TASK_PLACE } from './model';
import type { TourTask } from './model';

export const TASKS: readonly TourTask[] = [
  {
    id: 'group',
    title: 'Посчитать группу',
    about: 'Приборы, длина, автомат и кабель',
    steps: [
      { at: TASK_PLACE.HOME, act: 'press', title: 'Нажмите «Добавить»', compactTitle: 'Нажмите «+»', text: 'Откроется список: освещение, розетки или силовая группа.', target: '.add-b,.fab-b' },
      { at: TASK_PLACE.HOME, act: 'press', title: 'Выберите «Розетки»', text: 'Группа появится в списке и сразу откроется.', target: '.am-list .am-socket', menu: true },
      { at: TASK_PLACE.GROUP, act: 'fill', title: 'Впишите «телевизор» и выберите его', text: 'Мощность подставится сама. Её можно поправить в строке прибора.', target: '#editor .search', zone: '#editor .search,#editor .found', value: 'телевизор', pick: '#editor .found button', done: '#editor .app:not(.app-h)' },
      { at: TASK_PLACE.GROUP, act: 'press', title: 'Откройте «Линия и аппарат»', text: 'Здесь помещение, длина и фаза группы.', target: '#ed-tab-line' },
      { at: TASK_PLACE.GROUP, act: 'fill', title: 'Впишите длину кабеля', text: 'Сколько метров от щитка до распредкоробки. Потом нажмите «Дальше».', target: '#editor .len-f', value: '18' },
      { at: TASK_PLACE.GROUP, act: 'look', title: 'Автомат и кабель подобраны', text: 'Если что-то не по норме, под ними появится замечание с кнопкой исправления.', target: '#editor .ed-res > :first-child', zone: '#editor .ed-res > :nth-child(-n+2)' }
    ]
  },
  {
    id: 'plan',
    title: 'Обвести комнаты на плане',
    about: 'Комнаты по снимку, точки, чертежи и 3D',
    steps: [
      { at: TASK_PLACE.HOME, act: 'press', title: 'Нажмите «Инструменты»', compactTitle: 'Нажмите «Ещё»', text: 'План квартиры лежит в этом меню.', target: '.tabs .tab-tools' },
      { at: TASK_PLACE.HOME, act: 'press', title: 'Выберите «План квартиры»', text: 'Сюда добавляют фото, скриншот или PDF планировки.', target: '.tl-menu [role="menuitem"]', label: /^План (квартиры|дома)/, menu: true },
      { at: TASK_PLACE.PLAN, act: 'press', title: 'Откройте пример плана', text: 'На своём объекте здесь нажимают «Добавить фото или PDF плана».', target: '.fp-demo' },
      { at: TASK_PLACE.PLAN, act: 'press', title: 'Нажмите «Стены»', text: 'Здесь обводят комнаты, двери и окна.', target: '.fp-mode label', label: /^Стены$/ },
      { at: TASK_PLACE.PLAN, act: 'press', title: 'Нажмите внутрь кухни', text: 'Стены найдутся сами. Если не нашлись, протяните прямоугольник от угла до угла.', target: '.pl-aim', done: '.pl-stage .pl-room' },
      { at: TASK_PLACE.PLAN, act: 'fill', title: 'Проверьте название и размеры', text: 'Название прочитано со снимка, по нему подбираются точки. Неверное впишите сами. Потом нажмите «Дальше».', target: '.fp-side .fp-sel .f:has(input[list])', zone: '.fp-side .fp-sel .fp-two', value: 'Кухня' },
      { at: TASK_PLACE.PLAN, act: 'press', title: 'Нажмите «Точки»', text: 'Здесь ставят щиток, розетки и свет. Длины кабеля попадут в расчёт и смету.', target: '.fp-mode label', label: /^Точки$/ },
      { at: TASK_PLACE.PLAN, act: 'press', title: 'Нажмите «Расставить точки»', text: 'Места подбираются по виду комнаты. Любую точку можно передвинуть или удалить.', target: '.fp-fill-go' },
      { at: TASK_PLACE.PLAN, act: 'press', title: 'Нажмите «Чертежи»', text: 'Здесь каждая стена с высотами точек, расстояниями от углов и штробами. Их можно напечатать монтажнику.', target: '.fp-mode label', label: /^Чертежи$/ },
      { at: TASK_PLACE.PLAN, act: 'press', title: 'Нажмите «3D»', text: 'Квартира встанет в объёме. Нажмите на комнату, чтобы войти и увидеть точки, кабель и штробы.', target: '.fp-mode label', label: /^3D$/ }
    ]
  },
  {
    id: 'panel',
    title: 'Собрать щиток',
    about: 'Порядок сборки и лист на объект',
    hint: 'steps',
    steps: [
      { at: TASK_PLACE.HOME, act: 'press', title: 'Откройте «Щиток»', text: 'Он уже собран из ваших групп: вводной, УЗО и автоматы.', target: '.tabs [data-tour="panel"]' },
      { at: TASK_PLACE.PANEL, act: 'press', title: 'Нажмите «Сборка»', text: 'Откроется монтажная схема: что поставить и куда подключить.', target: '#pnl-tab-assembly' },
      { at: TASK_PLACE.BUILD, act: 'press', title: 'Нажмите «Собрать по шагам»', text: 'Схема покажет, что делать сначала. Дальше листайте кнопкой «Следующий шаг».', target: '#pnl-tp-assembly button', label: /^(Собрать по шагам|Следующий шаг)$/ },
      { at: TASK_PLACE.BUILD, act: 'press', title: 'Возьмите схему на объект', text: '«Печать листа» напечатает схему с таблицей проводов или сохранит её в PDF.', target: '[data-tour-view="panel"] button', label: /^Печать листа$/, own: true }
    ]
  },
  {
    id: 'estimate',
    title: 'Отправить смету',
    about: 'Цены, вариант и ссылка заказчику',
    hint: 'estimate',
    steps: [
      { at: TASK_PLACE.HOME, act: 'press', title: 'Откройте «Смету»', text: 'Материалы и работы уже посчитаны по группам.', target: '.tabs [data-tour="estimate"]' },
      { at: TASK_PLACE.ESTIMATE, act: 'press', title: 'Нажмите «Показать ориентировочные цены»', text: 'Пустые цены заполнятся. Свою цену впишите в строку позиции.', target: '[data-tour-view="estimate"] button', label: /^Показать ориентировочные цены$/ },
      { at: TASK_PLACE.ESTIMATE, act: 'press', title: 'Выберите вариант', text: 'Состав и цена каждого варианта видны сразу. Заказчик тоже сможет выбрать.', target: '[data-tour-view="estimate"] .tier-h', label: /Надёжный/ },
      { at: TASK_PLACE.ESTIMATE, act: 'press', title: 'Отправьте смету заказчику', text: 'В меню ссылка, мессенджер и QR-код. Чтобы согласовать смету, заказчику нужен код рядом: сообщите его отдельно.', target: '[data-tour-view="estimate"] .rep-client .send-b', own: true }
    ]
  },
  {
    id: 'work',
    title: 'Сдать объект',
    about: 'Замеры, чек-лист и печать актов',
    steps: [
      { at: TASK_PLACE.HOME, act: 'press', title: 'Откройте «Щиток»', text: 'Замеры вписывают прямо на автоматах.', target: '.tabs [data-tour="panel"]' },
      { at: TASK_PLACE.PANEL, act: 'press', title: 'Нажмите «Замеры»', text: 'Откроется первая группа без замеров.', target: '#pnl-tab-meas' },
      { at: TASK_PLACE.MEAS, act: 'fill', title: 'Впишите показание прибора', text: 'Предел указан над полем. Рычажок автомата станет зелёным или красным. Потом нажмите «Дальше».', target: '#pnl-tp-meas input[aria-label*="Петля фаза-нуль"]', value: '0,6' },
      { at: TASK_PLACE.HOME, act: 'press', title: 'Откройте «Приёмку»', text: 'Здесь чек-лист: отмечайте пункты по мере проверки.', compactText: 'Вкладка внизу экрана. В «Приёмке» чек-лист объекта: отмечайте пункты по мере проверки.', target: '.tabs [data-tour="work"]' },
      { at: TASK_PLACE.CHECK, act: 'press', title: 'Нажмите «Документы»', text: 'Откроется список: акты, протокол, схема А3, паспорт и наклейки.', target: '#wk-tab-docs' },
      { at: TASK_PLACE.DOCS, act: 'press', title: 'Напечатайте комплект', text: '«Печать комплекта» напечатает все отмеченные документы. Лишние снимите в списке.', target: '[data-tour-view="work"] button', label: /^Печать комплекта/, own: true }
    ]
  },
  {
    id: 'me',
    title: 'Заполнить свои данные',
    about: 'Реквизиты и подпись для документов',
    hint: 'library',
    steps: [
      { at: TASK_PLACE.HOME, act: 'press', title: 'Нажмите на кружок справа вверху', text: 'Это «Мои данные». Они попадут в сметы, акты и протоколы.', target: '.appbar .ab-me' },
      { at: TASK_PLACE.LIBRARY, act: 'press', title: 'Откройте «Исполнитель и реквизиты»', text: 'В списке рядом подпись, печать, приборы и цены.', target: '.md-nav .md-ni', label: /^Исполнитель и реквизиты/ },
      { at: TASK_PLACE.LIBRARY, act: 'look', title: 'Впишите имя и контакты', text: 'Достаточно один раз: сохраняется само. Пустые поля можно заполнить позже.', target: '#mdName' }
    ]
  }
];

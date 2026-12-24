import { TOUR_SCENE } from './model';
import type { NewsStep } from './model';

export const NEWS: readonly NewsStep[] = [
  {
    id: 'groups',
    scene: TOUR_SCENE.HOME,
    title: 'Группы',
    news: [
      { name: 'Подщиток', text: 'баня, гараж или этаж со своим щитком' },
      { name: 'Вкладки группы', text: 'приборы, линия, замеры и расчёт в одной карточке' },
      { name: 'Запас линии', text: 'до какой длины хватит кабеля' }
    ],
    target: '.tabs [data-tour="groups"]'
  },
  {
    id: 'panel',
    scene: TOUR_SCENE.PANEL,
    title: 'Щиток',
    news: [
      { name: 'КЗ в группе', text: 'какой аппарат сработает и что останется без питания' },
      { name: 'Сборка', text: 'монтажная схема и шаги теперь на одной странице' }
    ],
    target: '.tabs [data-tour="panel"]'
  },
  {
    id: 'estimate',
    scene: TOUR_SCENE.ESTIMATE,
    title: 'Смета',
    news: [
      { name: 'Короткая ссылка', text: 'адрес не меняется, видно просмотр и ответ заказчика', account: true },
      { name: 'Заявка магазинам', text: 'магазин впишет цены по ссылке, вы сравните ответы', account: true },
      { name: 'Раскрой кабеля', text: 'какие куски отрезать от каждой бухты' }
    ],
    target: '.tabs [data-tour="estimate"]'
  },
  {
    id: 'work',
    scene: TOUR_SCENE.WORK,
    title: 'Приёмка',
    news: [
      { name: 'Паспорт щитка', text: 'QR-код на дверцу всегда открывает последнюю версию', account: true },
      { name: 'План на печать', text: 'лист для заказчика и лист для монтажника' }
    ],
    target: '.tabs [data-tour="work"]'
  },
  {
    id: 'tools',
    scene: TOUR_SCENE.HOME,
    title: 'Инструменты',
    compactTitle: 'Ещё',
    news: [
      { name: 'По фото', text: 'читает любой план: без подписей, боком и в PDF' },
      { name: 'Стены на плане', text: 'прямые и косые, названия со снимка, точки одной кнопкой' },
      { name: 'Неисправность', text: 'поиск по группам и заключение для заказчика' }
    ],
    target: '.tabs .tab-tools'
  },
  {
    id: 'me',
    scene: TOUR_SCENE.HOME,
    title: 'Мои данные и проекты',
    news: [
      { name: 'Аккаунт', text: 'проекты, реквизиты и цены на всех устройствах', account: true },
      { name: 'Без интернета', text: 'Ampli ставится на телефон и работает без сети' },
      { name: 'Бригада', text: 'задачи и отметки с объекта: «Проекты» → «Бригада»', account: true }
    ],
    target: '.appbar .ab-me'
  }
];

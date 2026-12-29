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
      { name: 'Три вида', text: 'щит снаружи, монтаж с проводами и однолинейная схема' },
      { name: 'Цепь аппарата', text: 'что питает аппарат, что он защищает и как загружен' },
      { name: 'Поиск линии', text: 'по прибору, помещению или номеру, с масштабом' }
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
      { name: 'Оплата по частям', text: 'аванс, платежи и остаток, его видит и заказчик' }
    ],
    target: '.tabs [data-tour="estimate"]'
  },
  {
    id: 'work',
    scene: TOUR_SCENE.WORK,
    title: 'Приёмка',
    news: [
      { name: 'Паспорт щитка', text: 'QR-код на дверцу всегда открывает последнюю версию', account: true },
      { name: 'Документы в PDF', text: 'смета, акт и протокол файлом прямо из приложения' },
      { name: 'Чертежи стен', text: 'высоты, расстояния от углов и штробы на печать' }
    ],
    target: '.tabs [data-tour="work"]'
  },
  {
    id: 'tools',
    scene: TOUR_SCENE.HOME,
    title: 'Инструменты',
    compactTitle: 'Ещё',
    news: [
      { name: 'Квартира в 3D', text: 'мебель, отделка, свет из окон и линейка' },
      { name: 'Точные стены', text: 'впишите длину каждой стены, 3D построится по ней' },
      { name: 'По фото', text: 'читает любой план: без подписей, боком и в PDF' }
    ],
    target: '.tabs .tab-tools'
  },
  {
    id: 'me',
    scene: TOUR_SCENE.HOME,
    title: 'Мои данные и проекты',
    news: [
      { name: 'Аккаунт', text: 'проекты, реквизиты и цены на всех устройствах', account: true },
      { name: 'Сроки объектов', text: 'замеры и сдача в «Проектах», файл для календаря' },
      { name: 'Бригада', text: 'задачи и отметки с объекта: «Проекты» → «Бригада»', account: true }
    ],
    target: '.appbar .ab-me'
  }
];

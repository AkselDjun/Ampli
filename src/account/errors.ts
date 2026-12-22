export const PASSWORD_MIN = 8;

const NO_MATCH = 'Почта или пароль не подходят. Проверьте их или восстановите пароль. Если регистрировались через Google, войдите через Google.';
const NOT_ON = 'Этот способ входа ещё не включён. Попробуйте другой.';
const CLOSED = '';

const TEXT: Record<string, string> = {
  'auth/email-already-in-use': 'Аккаунт с такой почтой уже есть. Войдите или восстановите пароль.',
  'auth/invalid-credential': NO_MATCH,
  'auth/wrong-password': NO_MATCH,
  'auth/user-not-found': NO_MATCH,
  'auth/invalid-email': 'Проверьте адрес почты: он должен быть вида name@mail.by.',
  'auth/weak-password': 'Пароль слишком простой. Возьмите длиннее или добавьте цифры.',
  'auth/password-does-not-meet-requirements': 'Пароль слишком простой. Добавьте заглавные буквы, цифры или знаки.',
  'auth/too-many-requests': 'Слишком много попыток. Подождите несколько минут и попробуйте снова.',
  'auth/quota-exceeded': 'Сервер входа сейчас перегружен. Попробуйте позже.',
  'auth/timeout': 'Сервер входа не ответил. Проверьте интернет и попробуйте снова.',
  'auth/network-request-failed': 'Нет связи с сервером входа. Проверьте интернет и попробуйте снова.',
  'auth/popup-blocked': 'Браузер не открыл окно Google. Разрешите всплывающие окна для этого сайта и нажмите ещё раз.',
  'auth/popup-closed-by-user': CLOSED,
  'auth/cancelled-popup-request': CLOSED,
  'auth/user-cancelled': CLOSED,
  'auth/account-exists-with-different-credential': 'Аккаунт с такой почтой уже есть. Войдите тем способом, которым регистрировались.',
  'auth/user-disabled': 'Этот аккаунт отключён. Напишите разработчику.',
  'auth/user-mismatch': 'Выбран другой аккаунт Google. Выберите тот, под которым вы вошли.',
  'auth/user-token-expired': 'Вход устарел. Войдите снова.',
  'auth/operation-not-allowed': NOT_ON,
  'auth/configuration-not-found': NOT_ON,
  'auth/unauthorized-domain': 'Вход с этого адреса сайта не разрешён. Откройте основной адрес Ampli.'
};

const CLOUD: Record<string, string> = {
  offline: 'Нет связи с облаком. Проверьте интернет и попробуйте снова.',
  'signed-out': 'Вход устарел. Выйдите и войдите снова.',
  denied: 'Облако не пустило этот аккаунт. Попробуйте позже или напишите разработчику.',
  missing: 'Хранение проектов в аккаунте ещё не включено на сервере. Попробуйте позже.',
  busy: 'Облако сейчас перегружено. Попробуйте через несколько минут.'
};

const codeOf = (e: unknown): string => (typeof e === 'object' && e !== null && 'code' in e ? String(e.code) : '');
export const triesOver = (e: unknown): boolean => codeOf(e) === 'auth/too-many-requests' || codeOf(e) === 'auth/quota-exceeded';
export const isWrong = (e: unknown): boolean => TEXT[codeOf(e)] === NO_MATCH || codeOf(e) === 'auth/email-already-in-use';

export const authError = (e: unknown, confirming = false): string => {
  const code = codeOf(e);
  if (confirming && TEXT[code] === NO_MATCH) return 'Пароль не подходит. Проверьте его и нажмите ещё раз.';
  return TEXT[code] ?? CLOUD[code] ?? 'Не получилось. Попробуйте ещё раз' + (code ? ' (код ' + code.replace('auth/', '') + ').' : '.');
};

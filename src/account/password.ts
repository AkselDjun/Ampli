import { PASSWORD_MIN } from './errors';

const COMMON = /^(?:p[a@]ss(?:word|w0rd)|qwerty(?:uiop)?|asdfghjkl?|zxcvbnm|йцукен(?:гшщзхъ?)?|фывапролд?|пароль|admin|iloveyou|letmein|welcome|electric|электрик|ampli)[\d!.@_-]*$/i;

export function passwordErr(pass: string, email: string): string {
  if (pass.length < PASSWORD_MIN) return 'Нужно не меньше ' + PASSWORD_MIN + ' знаков, сейчас ' + pass.length;
  if (/^\d+$/.test(pass)) return 'Пароль из одних цифр легко подобрать. Добавьте буквы';
  if (new Set(pass.toLowerCase()).size < 4) return 'Слишком много одинаковых знаков. Добавьте другие';
  if (COMMON.test(pass)) return 'Такой пароль подбирают первым. Придумайте другой';
  const mail = email.trim().toLowerCase();
  const name = mail.split('@')[0];
  const low = pass.toLowerCase();
  if (low === mail || (name.length > 3 && low.replace(/[\d\W_]+$/, '') === name.replace(/[\d\W_]+$/, ''))) return 'Пароль похож на вашу почту. Придумайте другой';
  return '';
}

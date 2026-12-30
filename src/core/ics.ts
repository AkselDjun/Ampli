import { isTime } from './visits';

export interface IcsEvent {
  uid: string;
  day: string;
  time?: string;
  rule?: string;
  title: string;
  where?: string;
  note?: string;
  alarm: string;
  alarmText: string;
}

const DAY = 86_400_000;
const HOUR = 3_600_000;

const icsText = (s: string): string => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([;,])/g, '\\$1');

const fold = (line: string): string => {
  const out: string[] = [];
  let cur = '';
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > 73) {
      out.push(cur);
      cur = ' ' + ch;
    } else cur += ch;
  }
  out.push(cur);
  return out.join('\r\n');
};

export const dayOf = (iso: string): number => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));

const compact = (ms: number): string => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

const floating = (day: string, time: string): string[] => {
  const at = (add: number): string => compact(dayOf(day) + (Number(time.slice(0, 2)) + add) * HOUR + Number(time.slice(3)) * 60_000).replace('Z', '');
  return ['DTSTART:' + at(0), 'DTEND:' + at(1)];
};

const when = ({ day, time, rule }: IcsEvent): string[] => {
  if (!isTime(time)) return ['DTSTART;VALUE=DATE:' + compact(dayOf(day)).slice(0, 8), 'DTEND;VALUE=DATE:' + compact(dayOf(day) + DAY).slice(0, 8)];
  if (rule) return floating(day, time);
  const at = new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)), Number(time.slice(0, 2)), Number(time.slice(3))).getTime();
  return ['DTSTART:' + compact(at), 'DTEND:' + compact(at + HOUR)];
};

export function icsFile(events: readonly IcsEvent[], now: number): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ampli//RU',
    'CALSCALE:GREGORIAN',
    ...events.flatMap(e => [
      'BEGIN:VEVENT',
      'UID:' + icsText(e.uid) + '@ampli',
      'DTSTAMP:' + compact(now),
      'SEQUENCE:' + Math.floor(now / 1000),
      ...when(e),
      ...(e.rule ? ['RRULE:' + e.rule] : []),
      'SUMMARY:' + icsText(e.title),
      ...(e.note ? ['DESCRIPTION:' + icsText(e.note)] : []),
      ...(e.where ? ['LOCATION:' + icsText(e.where)] : []),
      'BEGIN:VALARM',
      'TRIGGER:' + e.alarm,
      'ACTION:DISPLAY',
      'DESCRIPTION:' + icsText(e.alarmText),
      'END:VALARM',
      'END:VEVENT'
    ]),
    'END:VCALENDAR'
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}

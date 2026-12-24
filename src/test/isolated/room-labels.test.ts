import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rectAt } from '../../core/roomplan';
import { IDLE_MS, readRoomNames, seedLabels, stopReading } from '../../ui/floorplan/roomLabels';
import { column } from '../planpage';

const io = vi.hoisted(() => ({ open: vi.fn(), read: vi.fn(), close: vi.fn(), load: vi.fn(), photo: vi.fn(), crop: vi.fn() }));
vi.mock('../../ui/planOcr', () => ({ openReader: io.open }));
vi.mock('../../ui/floorplan/planImage', () => ({ loadImage: io.load }));
vi.mock('../../ui/floorplan/roomCrop', () => ({ cropRoom: io.crop }));
vi.mock('../../store/photos', () => ({ getPhoto: io.photo }));

const ROOM = rectAt([100, 100, 400, 400]);
const OTHER = rectAt([500, 100, 800, 400]);

beforeEach(() => {
  for (const f of Object.values(io)) f.mockReset();
  io.open.mockResolvedValue({ read: io.read, close: io.close });
  io.photo.mockResolvedValue(new Blob(['x']));
  io.load.mockResolvedValue({ naturalWidth: 1000 });
  io.crop.mockImplementation((_img: unknown, at: number[]) => at);
  io.read.mockResolvedValue(column([]));
});

afterEach(() => {
  stopReading();
  vi.useRealTimers();
});

describe('подписи комнат на снимке', () => {
  it('читает только выбранную комнату и останавливается на первой найденной подписи', async () => {
    io.read.mockResolvedValueOnce(column(['Кухня']));
    expect(await readRoomNames('shot', ROOM)).toEqual(['Кухня']);
    expect(io.crop).toHaveBeenCalledWith({ naturalWidth: 1000 }, ROOM);
    expect(io.read).toHaveBeenCalledTimes(1);
  });

  it('если прямо ничего нет, пробует другую разбивку и повороты', async () => {
    io.read.mockResolvedValueOnce(column(['| «>'])).mockResolvedValueOnce(column([])).mockResolvedValueOnce(column(['Коридор']));
    expect(await readRoomNames('shot', ROOM)).toEqual(['Коридор']);
    expect(io.read.mock.calls.map(c => c.slice(1))).toEqual([[false, 0], [true, 0], [false, 90]]);
    expect(await readRoomNames('shot', OTHER)).toEqual([]);
    expect(io.read).toHaveBeenCalledTimes(7);
  });

  it('комнаты читаются по очереди одним и тем же чтением, снимок открывается один раз', async () => {
    io.read.mockResolvedValueOnce(column(['Кухня'])).mockResolvedValueOnce(column(['Спальня']));
    expect(await Promise.all([readRoomNames('shot', ROOM), readRoomNames('shot', OTHER)])).toEqual([['Кухня'], ['Спальня']]);
    expect(io.open).toHaveBeenCalledTimes(1);
    expect(io.load).toHaveBeenCalledTimes(1);
  });

  it('после сбоя следующая попытка начинается заново', async () => {
    io.open.mockRejectedValueOnce(new Error('net'));
    await expect(readRoomNames('shot', ROOM)).rejects.toThrow('net');
    io.read.mockResolvedValueOnce(column(['Кухня']));
    expect(await readRoomNames('shot', ROOM)).toEqual(['Кухня']);
    expect(io.open).toHaveBeenCalledTimes(2);
  });

  it('остановка не ждёт зависшего чтения и закрывает его', async () => {
    io.read.mockReturnValueOnce(new Promise(() => undefined));
    const job = readRoomNames('shot', ROOM);
    await vi.waitFor(() => expect(io.read).toHaveBeenCalled());
    stopReading();
    await expect(job).rejects.toThrow('stopped');
    await vi.waitFor(() => expect(io.close).toHaveBeenCalledTimes(1));
    io.read.mockResolvedValueOnce(column(['Кухня']));
    expect(await readRoomNames('shot', ROOM)).toEqual(['Кухня']);
  });

  it('без дела чтение закрывается само и не занимает память', async () => {
    vi.useFakeTimers();
    io.read.mockResolvedValueOnce(column(['Кухня']));
    await readRoomNames('shot', ROOM);
    await vi.advanceTimersByTimeAsync(IDLE_MS - 1);
    expect(io.close).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(io.close).toHaveBeenCalledTimes(1);
  });

  it('на учебном плане подписи известны заранее, чтение не запускается', async () => {
    seedLabels('demo', [['Кухня', 200, 200], ['Спальня', 600, 200]]);
    expect(await readRoomNames('demo', ROOM)).toEqual(['Кухня']);
    expect(await readRoomNames('demo', rectAt([0, 500, 100, 600]))).toEqual([]);
    expect(io.open).not.toHaveBeenCalled();
  });
});

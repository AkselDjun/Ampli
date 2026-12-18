import { describe, expect, it } from 'vitest';
import { contentFor } from '../../core/templates';

describe('шаблоны квартир', () => {
  it.fails('2-комнатная квартира берёт Ко 0,4, как остальные квартиры', () => {
    expect(contentFor('k1', true).cfg.ko).toBe(0.4);
    expect(contentFor('k2', true).cfg.ko).toBe(0.4);
  });
});

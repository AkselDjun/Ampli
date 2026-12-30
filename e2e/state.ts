import { sampleProject } from '../src/test/demo';

const ORIGINS = ['http://localhost:4173', 'http://localhost:4174'];

export const NEW_DEVICE = { cookies: [], origins: [] };

export const known = () => {
  const p = { ...sampleProject(), id: 'known-flat' };
  const localStorage = [
    { name: 'ampli-v1', value: JSON.stringify({ cur: p.id, list: [p] }) },
    { name: 'ampli-demos', value: '1' }
  ];
  return { cookies: [], origins: ORIGINS.map(origin => ({ origin, localStorage })) };
};

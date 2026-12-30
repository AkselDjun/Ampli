import type { Project } from './types';
import { houseExample } from './examplehouse';
import { flatExample } from './exampleflat';
import { partExample } from './examplepart';

export const examples = (now = Date.now()): Project[] => [flatExample(now), houseExample(now), partExample(now)];

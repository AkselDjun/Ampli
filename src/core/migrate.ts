export const SCHEMA = 32;

type Raw = Record<string, unknown>;

const isRaw = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);

export function schemaOf(o: unknown): number {
  const s = isRaw(o) ? o.schema : undefined;
  return typeof s === 'number' && Number.isInteger(s) && s >= 1 ? s : 1;
}

export class NewerSchema extends Error {
  constructor() { super('newer schema'); }
}

export const isNewer = (o: unknown): boolean => schemaOf(o) > SCHEMA;

function v1to2(p: Raw): Raw {
  if (!Array.isArray(p.lines)) return p;
  const rcd = isRaw(p.cfg) && p.cfg.prot === 'rcd';
  const lines = p.lines.map(l => {
    if (!isRaw(l)) return l;
    const { where, kc, cos, ...rest } = l;
    void kc;
    void cos;
    const own = typeof rest.zone === 'string' && rest.zone.trim() ? rest.zone : '';
    const w = typeof where === 'string' ? where.trim() : '';
    return own || rcd || !w ? rest : { ...rest, zone: w.slice(0, 60) };
  });
  return { ...p, lines };
}

const v2to3 = (p: Raw): Raw => p;

const v3to4 = (p: Raw): Raw => p;

const v4to5 = (p: Raw): Raw => p;

const v5to6 = (p: Raw): Raw => p;

const v6to7 = (p: Raw): Raw => p;

const v7to8 = (p: Raw): Raw => p;

const v8to9 = (p: Raw): Raw => p;

const v9to10 = (p: Raw): Raw => p;

const v10to11 = (p: Raw): Raw => p;

const v11to12 = (p: Raw): Raw => p;

const v12to13 = (p: Raw): Raw => p;

const v13to14 = (p: Raw): Raw => p;

const v14to15 = (p: Raw): Raw => p;

const v15to16 = (p: Raw): Raw => p;

const v16to17 = (p: Raw): Raw => p;

const v17to18 = (p: Raw): Raw => p;

const v18to19 = (p: Raw): Raw => p;

const v19to20 = (p: Raw): Raw => p;

const v20to21 = (p: Raw): Raw => p;

const v21to22 = (p: Raw): Raw => p;

const v22to23 = (p: Raw): Raw => p;

const v23to24 = (p: Raw): Raw => p;

const v24to25 = (p: Raw): Raw => p;

const v25to26 = (p: Raw): Raw => p;

const v26to27 = (p: Raw): Raw => p;

const v27to28 = (p: Raw): Raw => p;

const v28to29 = (p: Raw): Raw => p;

const v29to30 = (p: Raw): Raw => p;

const v30to31 = (p: Raw): Raw => p;

const v31to32 = (p: Raw): Raw => p;

const STEPS: ((p: Raw) => Raw)[] = [v1to2, v2to3, v3to4, v4to5, v5to6, v6to7, v7to8, v8to9, v9to10, v10to11, v11to12, v12to13, v13to14, v14to15, v15to16, v16to17, v17to18, v18to19, v19to20, v20to21, v21to22, v22to23, v23to24, v24to25, v25to26, v26to27, v27to28, v28to29, v29to30, v30to31, v31to32];

export const needsMigration = (o: unknown): boolean => isRaw(o) && schemaOf(o) < SCHEMA;

export function migrate(o: unknown): unknown {
  if (!isRaw(o)) return o;
  let p: Raw = o;
  for (let v = schemaOf(o); v < SCHEMA; v++) p = STEPS[v - 1](p);
  return p;
}

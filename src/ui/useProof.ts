import { useEffect, useState } from 'react';
import type { Project } from '../core/types';
import type { Proof } from '../core/signcode';
import { checkReply } from '../core/signcode';
import type { ReplyText } from '../app/useAppLocation';

export type ProofState = Proof | 'wait';

export function useProof(p: Project | null, reply: ReplyText | null | undefined): ProofState | null {
  const ref = p?.id;
  const code = p?.signCode;
  const text = reply?.text;
  const signed = reply?.signed;
  const [got, setGot] = useState<{ key: string; proof: Proof } | null>(null);
  const key = ref && code && text && signed === undefined ? ref + ' ' + code + ' ' + text : '';

  useEffect(() => {
    if (!key || !ref || !code || !text) return undefined;
    let on = true;
    void checkReply(ref, code, text).catch((): Proof => 'bad').then(proof => { if (on) setGot({ key, proof }); });
    return () => { on = false; };
  }, [key, ref, code, text]);

  if (!code || !text) return null;
  if (signed !== undefined) return signed ? 'ok' : 'none';
  return got?.key === key ? got.proof : 'wait';
}

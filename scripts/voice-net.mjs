import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FROM = 'https://huggingface.co/alphacep/vosk-model-small-ru/resolve/4d68c4017bcfa44e2a79581f7933339e916a35da/';
const FILES = {
  'voice-sound.onnx': ['am/encoder.int8.onnx', '75653125bf3621d86a2b140ffd84a1c3b7610fc8cd49f2b6d70cf5786be0d085'],
  'voice-past.onnx': ['am/decoder.int8.onnx', '435752764fb93c3e3e8d2537b9d008700114c7e126461e7808de30ef4aed4696'],
  'voice-next.onnx': ['am/joiner.int8.onnx', 'a93e0afc2c82e94d366157b4a8b5f4cba6973ddea8f36ac94010b430be7823f1'],
  'voice-signs.txt': ['lang/unigram_500.vocab', 'b159479dd209823a82698ea4092b2627272d96fbe616b91409ed02bc6cfb8df4']
};
const DIR = join(process.cwd(), '.voice-net');
const sum = data => createHash('sha256').update(data).digest('hex');

mkdirSync(DIR, { recursive: true });
for (const [name, [path, want]] of Object.entries(FILES)) {
  const file = join(DIR, name);
  if (existsSync(file) && sum(readFileSync(file)) === want) continue;
  const r = await fetch(FROM + path);
  if (!r.ok) throw new Error(name + ': ' + r.status);
  const data = Buffer.from(await r.arrayBuffer());
  if (sum(data) !== want) throw new Error(name + ': checksum mismatch');
  writeFileSync(file, data);
  console.log(name, data.length);
}

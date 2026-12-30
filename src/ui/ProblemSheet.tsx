import { DoneFoot, Sheet } from './common';
import { ProblemBlock } from './ProblemBlock';

export function ProblemSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Сообщить о проблеме" kind="dialog" footer={<DoneFoot main={false} onDone={onClose} status="Проектов, адресов и контактов в отчёте нет" />}>
      <ProblemBlock bare />
    </Sheet>
  );
}

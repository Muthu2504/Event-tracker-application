'use client';

import { Dialog } from './Dialog';

/** One question in the middle of the screen, for anything that needs a second thought. The safe answer has the focus. */
export function Confirm({ title, children, yes, no, busy, onYes, onNo }: {
  title: string; children: React.ReactNode; yes: string; no: string; busy?: boolean; onYes: () => void; onNo: () => void;
}) {
  return (
    <Dialog title={title} variant="ask" onClose={onNo} footer={
      <div className="acts end">
        <button type="button" className="btn alt" data-autofocus onClick={onNo}>{no}</button>
        <button type="button" className="btn bad" disabled={busy} onClick={onYes}>{yes}</button>
      </div>
    }>
      <p>{children}</p>
    </Dialog>
  );
}

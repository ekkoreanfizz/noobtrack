import { useCallback, useEffect, useRef, useState } from 'react';
import DataChoice from '@/components/DataChoice';
import CreateScreen from '@/components/vault/CreateScreen';
import DamagedScreen, { BlockedScreen } from '@/components/vault/DamagedScreen';
import LockScreen from '@/components/vault/LockScreen';
import { tellAlive, type DataConflict } from '@/fileStore';
import { useUiZoom } from '@/uiZoom';
import { prepare, type Ask, type Start } from '@/vault/session';

/** Before the app: creates the password the first time, asks for it afterwards, and settles whose data to open with. */
export default function Gate({ onOpen }: { onOpen: () => void }) {
  useUiZoom();
  const [start, setStart] = useState<Start | null>(null);
  const [question, setQuestion] = useState<{ conflict: DataConflict; answer: (folder: boolean) => void } | null>(null);
  const once = useRef(false);
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    void prepare().then((s) => { if (s.kind === 'open') { onOpen(); return; } tellAlive(); setStart(s); });
  }, [onOpen]);
  const ask = useCallback<Ask>((conflict) => new Promise((done) => setQuestion({ conflict, answer: (folder) => { setQuestion(null); done(folder); } })), []);
  if (!start) return null;
  return (
    <>
      {question && <DataChoice conflict={question.conflict} onChoose={question.answer} />}
      {/* Kept underneath: it goes on once the question is answered. */}
      <div hidden={!!question}>{start.kind === 'create' ? <CreateScreen ask={ask} onOpen={onOpen} /> : start.kind === 'locked' ? <LockScreen head={start.head} ask={ask} onOpen={onOpen} onDamaged={() => setStart({ kind: 'damaged' })} /> : start.kind === 'damaged' ? <DamagedScreen /> : <BlockedScreen />}</div>
    </>
  );
}

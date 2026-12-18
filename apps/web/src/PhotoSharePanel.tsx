import { useEffect, useMemo, useRef, useState } from 'react';
import { formatBytes } from './domain';
import type { Photo } from './domain';
import { prepareFiles, shareablePhoto, shareGroups } from './photoShare';

interface Props {
  photos: Photo[];
  busy: boolean;
  run: (action: () => Promise<Photo[] | void>) => Promise<void>;
  resolve: (ids: string[]) => Promise<Photo[]>;
  read: (photo: Photo) => Promise<Blob>;
  current: () => boolean;
  record: (ids: string[]) => Promise<Photo[]>;
  confirm: (ids: string[]) => Promise<Photo[]>;
  member: string;
}

const unavailable = '이 기기에서 이 묶음을 공유할 수 없어요. 아래에서 원본을 내려받거나 선택 수를 줄여 주세요.';

export function PhotoSharePanel({ photos, busy, run, resolve, read, current, record, confirm, member }: Props) {
  const [individual, setIndividual] = useState(false);
  const groups = useMemo(() => individual ? photos.map(photo => [photo]) : shareGroups(photos), [photos, individual]);
  const [page, setPage] = useState(0);
  const [ready, setReady] = useState<{ files: File[]; expires: number } | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState<Set<string>>(new Set());
  const cancelled = useRef(false);
  const batch = groups[page];
  const ids = batch?.map(photo => photo.id) ?? [];
  useEffect(() => () => { cancelled.current = true; }, []);
  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => setReady(null), Math.max(0, ready.expires - Date.now()));
    return () => window.clearTimeout(timer);
  }, [ready]);

  if (!batch) return null;
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
    return <div className="save-help">{photos.length > 1
      ? 'ZIP은 파일 앱에서 압축을 풀고, 사진을 선택해 사진 앱에 저장하세요.'
      : '원본을 내려받은 뒤 파일 앱에서 열어 사진 앱에 저장하세요.'}</div>;
  }

  const supported = batch.every(shareablePhoto) && message !== unavailable;
  const delivered = ids.every(id => sent.has(id));
  const unconfirmed = batch.filter(photo => photo.requestedBy.includes(member) && !photo.receivedBy.includes(member));
  function changePage(index: number) {
    setReady(null); setMessage(''); setPage(index);
  }

  async function prepare() {
    cancelled.current = false;
    setMessage(''); setDone(0);
    try {
      const fresh = await resolve(ids);
      // A cover may have been replaced since the download dialog opened.
      if (fresh.length !== ids.length || fresh.some((photo, index) => photo.id !== ids[index])) throw new Error('사진 목록 변경');
      const files = await prepareFiles(fresh, read, () => !cancelled.current && current(), setDone);
      if (!files.length) return;
      try {
        if (navigator.canShare({ files })) {
          setReady({ files, expires: Date.now() + 90_000 });
          return;
        }
      } catch { /* rejected by the browser or its permissions policy */ }
      setMessage(unavailable);
    } finally { setDone(null); }
  }

  async function share() {
    if (!ready || !current() || ready.expires <= Date.now()) { setReady(null); return; }
    setMessage('');
    // This must stay synchronous with the second tap, even on a slow connection.
    try { await navigator.share({ files: ready.files }); }
    catch (reason) {
      if (reason instanceof DOMException && reason.name === 'AbortError') {
        setMessage('공유를 마치지 않았어요. 다시 열거나 원본을 내려받을 수 있어요.');
      } else {
        setReady(null); setMessage(unavailable);
      }
      return;
    }
    if (!current() || cancelled.current) return;
    setReady(null);
    setSent(previous => new Set([...previous, ...ids]));
    setMessage('공유 메뉴로 전달했어요. 사진 앱에서 확인한 뒤 받았음으로 표시하세요.');
    try { return await record(ids); }
    catch (reason) {
      setMessage('공유 메뉴로 전달했지만 요청 기록을 갱신하지 못했어요. 사진 앱에서 먼저 확인하세요.');
      throw reason;
    }
  }

  return <section className="photo-share" aria-label="사진첩에 저장">
    <div className="share-heading">
      <strong>사진첩에 저장</strong>
      <span>{batch.length}개 · {formatBytes(batch.reduce((sum, photo) => sum + photo.size, 0))}</span>
    </div>
    {groups.length > 1 && <span className="share-range">{batch[0].name}{batch.length > 1 && ' ~ ' + batch.at(-1)!.name}</span>}
    {groups.length > 1 && <div className="share-pages">
      <button disabled={busy || page === 0} onClick={() => changePage(page - 1)}>이전 묶음</button>
      <output>{page + 1} / {groups.length}{delivered && ' · 전달함'}</output>
      <button disabled={busy || page + 1 >= groups.length} onClick={() => changePage(page + 1)}>다음 묶음</button>
    </div>}
    <div role="status">{!supported ? unavailable : message || (ready ? '공유 메뉴에서 이미지 저장이나 사진 앱을 선택하세요.' : '원본을 준비한 뒤 기기의 공유 메뉴를 열어요.')}</div>
    {!supported && batch.length > 1 && <button className="button secondary" disabled={busy} onClick={() => {
      setIndividual(true);
      changePage(photos.indexOf(batch[0]));
    }}>한 개씩 공유하기</button>}
    {done !== null ? <div className="share-progress">
      <progress max={batch.length} value={done} aria-label="공유 원본 준비" /><span>{done}/{batch.length}</span>
      <button onClick={() => { cancelled.current = true; setMessage('원본 준비를 중단했어요.'); }}>준비 중단</button>
    </div> : supported && <button className={delivered && !ready ? 'button secondary' : 'button primary'} disabled={busy} onClick={() => void run(ready ? share : prepare)}>
      {ready ? '공유 메뉴 열기' : delivered ? '원본 다시 준비' : '사진첩 저장용 원본 준비'}
    </button>}
    {delivered && unconfirmed.length > 0 && !ready && done === null && <button className="button primary" disabled={busy}
      onClick={() => void run(async () => {
        const updated = await confirm(unconfirmed.map(photo => photo.id));
        setMessage('받았음으로 표시했어요. 개별 목록에서 되돌릴 수 있어요.');
        return updated;
      })}>받았음 확인 · {unconfirmed.length}개</button>}
  </section>;
}

import tripIllustration from './assets/trip.svg';
import { visibleError } from './feedback';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createUploadRecovery, addRecoveryCompletion, loadUploadRecovery, saveUploadRecovery, clearUploadRecovery, createRecoveryMatcher, retainActiveCompletions } from './uploadRecovery';
import type { UploadRecovery } from './uploadRecovery';
import { ThumbnailCache } from './thumbnailCache';
import { PhotoSharePanel } from './PhotoSharePanel';
import { PhotoGrid } from './PhotoGrid';
import { AlbumNotifications } from './AlbumNotifications';
import { PUSH_ENABLED } from './server/push';
import { notificationAlbum } from './pushPayload';
import * as sharedApi from './server/api';
import { ApprovalRequired } from './server/api';
import type { Album, SharedMember, SimilarPhotos } from './server/api';
import { registerPasskey, signInWithPasskey, passkeySupported } from './server/passkey';
import { beginGoogleAuth, GOOGLE_LOGIN_ENABLED } from './server/google';
import { inviteShareUrl, inviteTokenFromInput } from './server/invite';
import googleSignInIcon from './assets/google-sign-in.svg';
import type { ChangeEvent, DragEvent, ReactNode } from 'react';
import { server, ServerError } from './server/index';
import { ACCOUNT_SIGNED_OUT_KEY, isAccountSignedOut, logoutAccount, resumeAccount } from './server/accountSession';
import { createPhotoArchive, validateArchiveSize, splitArchiveItems, MAX_ARCHIVE_BYTES } from './archive';
import { isTrashed, isVideo, MEMBERS, defaultAlbumName, mergeUploadedPhoto, filterPhotos, formatBytes, matchesFilters, buildPhotoStacks, representativeDownloadIds } from './domain';
import type { MemberId, Photo, PhotoFilter, ProcessingKind, ProcessingJob } from './domain';
import { validateFile as validateLocalFile, importPhotos, loadPhotos, loadPreferences, savePreferences, seedDemo, setDownloadState, setTrashState } from './storage';

type IconName = 'plus' | 'arrow' | 'download' | 'check' | 'close' | 'left' | 'right' | 'expand' | 'play' | 'pause' | 'image' | 'layers' | 'lock' | 'retry' | 'alert' | 'copy' | 'user' | 'clock' | 'sparkles' | 'star' | 'minus' | 'invite' | 'settings' | 'share' | 'trash';
function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, ReactNode> = {
    trash: <><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" /></>,
    invite: <><circle cx="9" cy="7" r="4" /><path d="M2 21v-3a7 7 0 0 1 11-5m5-3v8m-4-4h8" /></>,
    settings: <><path d="m10 3-.6 2.2-2 .9-2-.7-2 3.4L5 10.5v3l-1.6 1.7 2 3.4 2-.7 2 .9L10 21h4l.6-2.2 2-.9 2 .7 2-3.4-1.6-1.7v-3l1.6-1.7-2-3.4-2 .7-2-.9L14 3Z" /><circle cx="12" cy="12" r="3" /></>,
    share: <><path d="M12 15V3m-4 4 4-4 4 4M5 12v8h14v-8" /></>,
    minus: <path d="M5 12h14" />,
    star: <path d="m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.4-5.7-3-5.7 3 1.1-6.4-4.6-4.5 6.4-.9Z" />,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    sparkles: <><path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z" /><path d="M20 2v4m-2-2h4" /></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="3" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
    retry: <><path d="M20 7v5h-5M4 17v-5h5" /><path d="M6 8a7 7 0 0 1 12-2l2 3M4 15l2 3a7 7 0 0 0 12-2" /></>,
    alert: <><path d="M12 3 2 21h20Z" /><path d="M12 9v5m0 3v1" /></>,
    copy: <><rect x="8" y="8" width="12" height="13" rx="2" /><path d="M15 8V3H3v13h5" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 22v-3a8 8 0 0 1 16 0v3" /></>,
    plus: <path d="M12 5v14M5 12h14" />,
    arrow: <path d="M7 17 17 7M7 7h10v10" />,
    download: <><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    close: <path d="m6 6 12 12M6 18 18 6" />,
    left: <path d="m15 5-7 7 7 7" />,
    right: <path d="m9 5 7 7-7 7" />,
    expand: <path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5" />,
    play: <path d="m8 4 12 8-12 8Z" />,
    pause: <path d="M8 4v16M16 4v16" />,
    image: <><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="8" cy="8" r="1" /><path d="m3 17 6-6 4 4 3-3 5 5" /></>,
    layers: <><path d="m12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5" /></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function gridColumnLimit() {
  return window.innerWidth < 600 ? Math.max(2, Math.min(6, Math.floor((window.innerWidth * 0.88 + 5) / 49))) : 8;
}

const RESUME_KEY = `phogaem:${import.meta.env.BASE_URL}:resume-shared`;
type ManagerView = 'create' | 'join' | 'invite' | 'settings' | 'account';

const FILTERS: { id: PhotoFilter; label: string }[] = [
  { id: 'all', label: '전체' }, { id: 'others', label: '내 사진 제외' },
  { id: 'mine', label: '내 사진' }, { id: 'unreceived', label: '받은 사진 제외' },
  { id: 'duplicates', label: '중복' }, { id: 'trash', label: '휴지통' },
];

// Remote originals are loaded only near the viewport and released when off-screen.
// This map deduplicates in-flight reads; it does not retain all original blobs.
const originalReads = new Map<string, Promise<Blob>>();
// Small previews survive scrolling; originals remain in-flight-only.
const thumbnailCache = new ThumbnailCache();
const ApprovalContext = createContext<(error: ApprovalRequired) => void>(() => {});
async function originalBlob(photo: Photo): Promise<Blob> {
  if (photo.blob) return photo.blob;
  if (!photo.albumId) throw new Error('사진의 보관함을 찾지 못했어요.');
  const key = `${photo.albumId}:${photo.id}:${photo.trashedAt ?? "active"}`;
  let pending = originalReads.get(key);
  if (!pending) {
    pending = sharedApi.getPhotoBlob(photo.albumId, photo.id, isTrashed(photo)).finally(() => { if (originalReads.get(key) === pending) originalReads.delete(key); });
    originalReads.set(key, pending);
  }
  return pending;
}

async function thumbnailBlob(photo: Photo, priority: () => number): Promise<Blob> {
  if (!photo.albumId) throw new Error('사진의 보관함을 찾지 못했어요.');
  const key = `${photo.albumId}:${photo.id}:${photo.trashedAt ?? "active"}`;
  return thumbnailCache.get(key, () => sharedApi.getThumbnailBlob(photo.albumId!, photo.id, priority, isTrashed(photo)));
}

function Preview({ photo, large = false, thumbnailOnly = false }: { photo: Photo; large?: boolean; thumbnailOnly?: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  const onApprovalRequired = useContext(ApprovalContext);
  const [near, setNear] = useState(!!photo.blob || large);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [decodeFailed, setDecodeFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const video = isVideo(photo);
  const thumbnailState = !large && photo.albumId ? photo.processing?.thumbnail.state ?? (thumbnailOnly ? 'pending' : undefined) : undefined;
  useEffect(() => {
    if (photo.blob || large || !container.current) return;
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: thumbnailState === 'succeeded' ? '1200px' : '150px' });
    observer.observe(container.current);
    return () => observer.disconnect();
  }, [photo.blob, large, thumbnailState, video]);
  useEffect(() => {
    if ((video && !large && !thumbnailState) || !near || (thumbnailState !== undefined && thumbnailState !== 'succeeded')) { setUrl(''); setError(''); setDecodeFailed(false); return; }
    let active = true;
    let objectUrl = '';
    setError(''); setDecodeFailed(false);
    const thumbnailPriority = () => {
      const element = container.current;
      if (!element?.isConnected) return Infinity;
      const rect = element.getBoundingClientRect();
      return Math.max(0, -rect.bottom, rect.top - window.innerHeight);
    };
    (thumbnailState ? thumbnailBlob(photo, thumbnailPriority) : originalBlob(photo)).then(blob => {
      if (!active) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    }).catch(reason => {
      if (!active) return;
      if (reason instanceof ApprovalRequired) onApprovalRequired(reason);
      else setError('사진을 불러오지 못했어요.');
    });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [photo.id, photo.albumId, photo.blob, photo.trashedAt, thumbnailState, near, retry, onApprovalRequired, video, large]);
  return <div ref={container} className="preview-container">{video && !large && !thumbnailState ? <span className="preview-loading" role="img" aria-label={`${photo.name} 동영상`}><Icon name="play" size={32} /></span> : thumbnailState && thumbnailState !== 'succeeded' ? <span className="preview-loading" role="img" aria-label={`${photo.name} 미리보기 ${thumbnailState === 'failed' ? '없음' : '준비 중'}`}><Icon name={thumbnailState === 'pending' ? 'clock' : thumbnailState === 'running' ? 'retry' : 'image'} size={32} /></span> : error || decodeFailed ? <div className="preview-fallback" role="img" aria-label="미리보기 없음"><Icon name={error ? 'alert' : 'image'} size={large ? 52 : 30} />{error && large && <button className="icon-button" aria-label="미리보기 재시도" onClick={() => setRetry(retry + 1)}><Icon name="retry" /></button>}</div>
    : url && video && large ? <video src={url} aria-label={photo.name} controls playsInline preload="metadata" onError={() => setDecodeFailed(true)} /> : url ? <img draggable={false} src={url} alt={photo.name} loading={large ? 'eager' : 'lazy'} onError={() => setDecodeFailed(true)} /> : <span className="preview-loading" aria-label="사진 불러오는 중"><Icon name="image" size={large ? 40 : 24} /></span>}</div>;
}

function ProcessingIndicator({ photo, kind, job, disabled, onRetry }: { photo: Photo; kind: ProcessingKind; job: ProcessingJob; disabled: boolean; onRetry: () => void }) {
  const label = `${photo.name} ${kind === 'thumbnail' ? '썸네일' : '사진 분석'} ${({ pending: '대기', running: '진행 중', succeeded: '완료', failed: '재시도' })[job.state]}`;
  const content = <><Icon name={kind === 'thumbnail' ? 'image' : 'sparkles'} size={15} /><Icon name={job.state === 'pending' ? 'clock' : job.state === 'running' || job.state === 'failed' ? 'retry' : 'check'} size={13} /></>;
  return job.state === 'failed' ? <button className="processing-state failed" aria-label={label} disabled={disabled} onClick={onRetry}>{content}</button> : <span className={`processing-state ${job.state}`} role="img" aria-label={label}>{content}</span>;
}

function PhotoCard({ photo, member, members, selected, onSelect, onView, onProcessing, busy, stackCount = 1, stackPhotos = [], selectionMode = false }: { photo: Photo; selectionMode?: boolean; stackCount?: number; stackPhotos?: Photo[]; member: MemberId; members: SharedMember[]; selected: boolean; onSelect: () => void; onView: () => void; onProcessing: () => void; busy: boolean }) {
  const received = photo.receivedBy.includes(member);
  const jobs = (isTrashed(photo) ? [] : ['thumbnail', 'vision'] as const).flatMap(kind => photo.processing?.[kind] ? [{ kind, job: photo.processing[kind]! }] : []);
  const duplicate = !isVideo(photo) && (photo.importCount ?? photo.contributors.length) > 1;
  return <article data-photo-id={photo.id} className={`photo-card ${selected ? 'is-selected' : ''} ${stackCount > 1 ? 'photo-stack' : ''}`}>
    {stackPhotos.slice(1, 3).reverse().map(value => <div key={value.id} className="photo-stack-layer" aria-hidden="true"><Preview photo={value} thumbnailOnly /></div>)}
    <div className="photo-frame">
      <button className="photo-open" disabled={busy && selectionMode} onClick={onView} aria-label={`${photo.name} ${selectionMode ? '선택 전환' : '크게 보기'}`} aria-pressed={selectionMode ? selected : undefined}><Preview photo={photo} /></button>
      <button className="photo-select" aria-label={`${photo.name} 선택`} aria-pressed={selected} disabled={busy} onClick={onSelect}>{selected && <Icon name="check" size={15} />}</button>
      {(duplicate || stackCount > 1) && <span className="photo-badge duplicate" aria-label={`중복 ${stackCount > 1 ? stackCount : photo.importCount ?? photo.contributors.length}`}><Icon name="layers" size={13} />{stackCount > 1 ? stackCount : photo.importCount ?? photo.contributors.length}</span>}
      {received && <span className="photo-badge received"><Icon name="check" size={13} /></span>}
      {isVideo(photo) && <span className="photo-badge video-badge" aria-label="동영상"><Icon name="play" size={13} /></span>}
      {jobs.length > 0 && <div className="processing-states" aria-label={`${photo.name} 처리 상태`}>{jobs.filter(({ job }) => job.state !== 'failed').map(({ kind, job }) => <ProcessingIndicator key={kind} photo={photo} kind={kind} job={job} disabled={busy} onRetry={() => {}} />)}{jobs.some(({ job }) => job.state === 'failed') && <button className="icon-button processing-summary" aria-label={`${photo.name} 처리 상태`} disabled={busy} onClick={onProcessing}><Icon name="alert" size={18} /></button>}</div>}
    </div>
    <div className="photo-info visually-hidden"><span className="photo-name">{photo.name}</span><span className="photo-size">{formatBytes(photo.size)}</span></div>
    <div className="photo-meta visually-hidden"><span>{photo.contributors.map(id => members.find(m => m.id === id)?.name ?? id).join(' · ')}</span><span aria-label={received ? '받았음 확인' : photo.requestedBy.includes(member) ? '다운로드 요청됨' : '원본'}>{photo.requestedBy.includes(member) && <Icon name={received ? 'check' : 'download'} size={14} />}</span></div>
  </article>;
}

const DAY_MS = 86_400_000;

function ExpiryDate({ expiresAt, now }: { expiresAt: number; now: number }) {
  const date = new Date(expiresAt);
  const days = Math.max(0, Math.ceil((expiresAt - now) / DAY_MS));
  return <span className="album-expiry">
    <b>D-{days}</b>
    <time dateTime={date.toISOString()}>{date.toLocaleString('ko-KR', {
      month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
    })} 만료</time>
  </span>;
}

function Modal({ children, label, onClose, className = '' }: { children: ReactNode; label: string; onClose: () => void; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const dialog = ref.current!;
    const previous = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => { dialog.close(); previous?.focus(); };
  }, []);
  return <dialog ref={ref} className={className} aria-label={label} onCancel={event => { event.preventDefault(); closeRef.current(); }} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>{children}</dialog>;
}

function Viewer({ photos, initialId, onClose, onDownload, onNotice, onTrash, canManage, busy, trashMode }: { photos: Photo[]; initialId: string; onClose: () => void; onDownload: (id: string) => void; onNotice: (text: string) => void; onTrash: (id: string) => void; canManage: (photo: Photo) => boolean; busy: boolean; trashMode: boolean }) {
  const [index, setIndex] = useState(Math.max(0, photos.findIndex(p => p.id === initialId)));
  const [playing, setPlaying] = useState(false);
  const [fullscreenFailed, setFullscreenFailed] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const photo = photos[index % photos.length];
  const move = (delta: number) => { setPlaying(false); setIndex(i => (i + delta + photos.length) % photos.length); };
  useEffect(() => {
    if (!playing || photos.filter(value => !isVideo(value)).length < 2) return;
    const timer = window.setInterval(() => setIndex(i => {
      for (let step = 1; step <= photos.length; step += 1) {
        const next = (i + step) % photos.length;
        if (!isVideo(photos[next])) return next;
      }
      return i;
    }), 4000);
    return () => window.clearInterval(timer);
  }, [playing, photos]);
  async function fullscreen() {
    setFullscreenFailed(false);
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (container.current?.requestFullscreen) await container.current.requestFullscreen();
      else { setFullscreenFailed(true); onNotice('이 브라우저에서는 전체 화면을 지원하지 않아요.'); }
    } catch { setFullscreenFailed(true); onNotice('전체 화면을 열지 못했어요. 브라우저 권한을 확인해 주세요.'); }
  }
  return <Modal label="사진 크게 보기" onClose={onClose} className="viewer-dialog">
    <div ref={container} className="viewer" onKeyDown={event => {
      if (event.target instanceof HTMLVideoElement) return;
      if (event.key === 'ArrowLeft') { event.preventDefault(); move(-1); }
      if (event.key === 'ArrowRight') { event.preventDefault(); move(1); }
    }}>
      <header className="viewer-header"><div><strong>{photo.name}</strong><span>{index + 1} / {photos.length} · {formatBytes(photo.size)}</span></div><div className="viewer-actions">
        <button className="icon-button" disabled={isVideo(photo) || photos.filter(value => !isVideo(value)).length < 2} onClick={() => setPlaying(!playing)} aria-label={playing ? '슬라이드쇼 일시정지' : '슬라이드쇼 시작'} aria-pressed={playing}><Icon name={playing ? 'pause' : 'play'} /></button>
        <button className="icon-button" onClick={fullscreen} aria-label="전체 화면" aria-invalid={fullscreenFailed}><Icon name={fullscreenFailed ? 'alert' : 'expand'} /></button>
        <button className="icon-button" disabled={busy || trashMode} onClick={() => onDownload(photo.id)} aria-label="이 사진 다운로드"><Icon name="download" /></button>
        <button className="icon-button" disabled={busy || !canManage(photo)} onClick={() => onTrash(photo.id)} aria-label={trashMode ? "이 사진 복원" : "이 사진 휴지통으로 이동"}><Icon name={trashMode ? "retry" : "trash"} /></button><button className="icon-button" onClick={onClose} aria-label="뷰어 닫기"><Icon name="close" /></button>
      </div></header>
      <div className="viewer-stage"><button className="icon-button viewer-prev" onClick={() => move(-1)} disabled={photos.length < 2} aria-label="이전 사진"><Icon name="left" size={28} /></button><Preview key={photo.id} photo={photo} large /><button className="icon-button viewer-next" onClick={() => move(1)} disabled={photos.length < 2} aria-label="다음 사진"><Icon name="right" size={28} /></button></div>

    </div>
  </Modal>;
}


function Comparison({ photos, selected, selectedCount, busy, initialPage, onSelect, onView, onDownload, onClose, representativeId, onRepresentative, onSeparate, failure }: {
  photos: Photo[]; selected: Set<string>; selectedCount: number; busy: boolean; initialPage: number;
  failure?: ReactNode; representativeId?: string; onRepresentative: (id: string) => void; onSeparate: (id: string) => void;
  onSelect: (id: string) => void; onView: (id: string, page: number) => void; onDownload: () => void; onClose: () => void;
}) {
  const [page, setPage] = useState(initialPage);
  const pages = Math.ceil(photos.length / 4);
  const current = Math.min(page, Math.max(0, pages - 1));
  const start = current > 0 && photos.length - current * 4 === 1 ? current * 4 - 1 : current * 4;
  const pagePhotos = photos.slice(start, current * 4 + 4);
  return <Modal label="사진 비교" onClose={onClose} className="comparison-dialog">
    <header className="dialog-header"><h2>비교</h2><div className="comparison-navigation">
      {pages > 1 && <><button className="icon-button" aria-label="이전 비교 사진" disabled={current === 0} onClick={() => setPage(current - 1)}><Icon name="left" /></button><output aria-label="비교 페이지">{current + 1}/{pages}</output><button className="icon-button" aria-label="다음 비교 사진" disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}><Icon name="right" /></button></>}
      <button className="icon-button" aria-label="비교 닫기" onClick={onClose}><Icon name="close" /></button>
    </div></header>
    {failure}
    <div className="comparison-grid" data-count={pagePhotos.length}>{pagePhotos.map(photo => <article key={photo.id} className={`comparison-photo ${selected.has(photo.id) ? 'is-selected' : ''}`}>
      <div className="comparison-open"><Preview photo={photo} thumbnailOnly /><button className="icon-button comparison-expand" disabled={busy} aria-label={`${photo.name} 크게 보기`} onClick={() => onView(photo.id, current)}><Icon name="expand" /></button></div>
      <div className="comparison-photo-info"><span>{photo.name}</span><button className="icon-button" aria-label={`${photo.name} 대표사진`} aria-pressed={photo.id === representativeId} disabled={busy || photo.id === representativeId} onClick={() => onRepresentative(photo.id)}><Icon name="star" /></button><button className="button secondary separate-photo" aria-label={`${photo.name} 중복에서 빼기`} disabled={busy} onClick={() => onSeparate(photo.id)}>분리</button><button className="button secondary" aria-label={`${photo.name} 비교 선택`} aria-pressed={selected.has(photo.id)} disabled={busy || !!representativeId && photo.id !== representativeId} onClick={() => onSelect(photo.id)}><Icon name={selected.has(photo.id) ? 'check' : 'plus'} />선택</button></div>
    </article>)}</div>
    <footer className="comparison-footer"><output aria-label="선택한 사진 수">{selectedCount}</output><button className="button primary" aria-label="선택 다운로드" disabled={busy || selectedCount === 0} onClick={onDownload}><Icon name="download" />선택 다운로드</button></footer>
  </Modal>;
}

export default function App({ initialAuthError = '' }: { initialAuthError?: string }) {
  const [preferences] = useState(loadPreferences);
  const [selectionMode, setSelectionMode] = useState(false);
  const [maxColumns, setMaxColumns] = useState(gridColumnLimit);
  const [columns, setColumns] = useState(() => Math.min(preferences.columns ?? (window.innerWidth < 600 ? 2 : window.innerWidth < 1100 ? 3 : 4), gridColumnLimit()));
  const [localMember, setLocalMember] = useState<MemberId>(preferences.member);
  const [remote, setRemote] = useState<{ userId: string; albums: Album[]; album: Album | null; members: SharedMember[] } | null>(null);
  const [pendingNotificationAlbum, setPendingNotificationAlbum] = useState(() => notificationAlbum(location.hash));
  const [localMode, setLocalMode] = useState(false);
  const [pickerPending, setPickerPending] = useState(false);
  const [pickerGeneration, setPickerGeneration] = useState(0);
  const pickerSource = useRef<{ epoch: number; albumId: string | undefined; local: boolean } | null>(null);
  const [uploadPhase, setUploadPhase] = useState<'preparing' | 'uploading' | 'finishing' | null>(null);
  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [uploadSummary, setUploadSummary] = useState<{ done: number; total: number; bytes: number; totalBytes: number } | null>(null);
  const queueRegion = useRef<HTMLElement>(null);
  const [recoveryChecked, setRecoveryChecked] = useState<number | null>(null);
  const [queueOpen, setQueueOpen] = useState(false);
  const [queuePage, setQueuePage] = useState(0);
  const [stopRequested, setStopRequested] = useState(false);
  const uploadStop = useRef(false);
  const [recoveryAvailable, setRecoveryAvailable] = useState<UploadRecovery | null>(null);
  const recoveringSelection = useRef(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [rejectedFiles, setRejectedFiles] = useState<Set<File>>(new Set());
  const [uploadFailure, setUploadFailure] = useState<'connection' | 'capacity' | 'file' | null>(null);
  const [nickname, setNickname] = useState('');
  const [memberRemoval, setMemberRemoval] = useState<{ id: string; name: string } | null>(null);
  const [ownerNickname, setOwnerNickname] = useState('');
  const [registeredFor, setRegisteredFor] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const retryAction = useRef<(() => Promise<Photo[] | void>) | null>(null);
  const [managerOpen, setManagerOpen] = useState(() => new URLSearchParams(location.hash.slice(1)).has('invite'));
  const [managerView, setManagerView] = useState<ManagerView>('create');
  const [albumTitle, setAlbumTitle] = useState(defaultAlbumName);
  const suggestedTitle = useRef(albumTitle);
  const [incomingInvite, setIncomingInvite] = useState(() => new URLSearchParams(location.hash.slice(1)).has('invite'));
  const autoJoinAttempted = useRef(false);
  const [inviteFailure, setInviteFailure] = useState<'invalid' | 'full' | 'retry' | null>(null);
  const [inviteToken, setInviteToken] = useState(() => new URLSearchParams(location.hash.slice(1)).get('invite') ?? '');
  const [inviteLink, setInviteLink] = useState('');
  const [inviteExpires, setInviteExpires] = useState(0);
  const operation = useRef(false);
  const sourceEpoch = useRef(0);
  const mutationEpoch = useRef(0);
  const [approvalCode, setApprovalCode] = useState<string | null>(null);
  const passkeyRegistered = registeredFor !== null && registeredFor === server.userId;
  const member = remote?.userId ?? localMember;
  const members = remote?.members ?? MEMBERS;
  const [filters, setFilters] = useState<PhotoFilter[]>(preferences.filters);
  const inTrash = filters.includes('trash');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const browsingBusy = busy && uploadPhase === null;
  const [error, setError] = useState(initialAuthError);
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [processingPhotoId, setProcessingPhotoId] = useState<string | null>(null);
  const [viewerId, setViewerId] = useState<string | null>(null);
  const [downloadIds, setDownloadIds] = useState<string[] | null>(null);
  const [requestedDownloadIds, setRequestedDownloadIds] = useState<Set<string>>(new Set());
  useEffect(() => { setRequestedDownloadIds(new Set()); }, [downloadIds]);
  const [dragging, setDragging] = useState(false);
  const [comparisonMode, setComparisonMode] = useState(false);
  const [candidates, setCandidates] = useState<SimilarPhotos | null>(null);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [candidatesError, setCandidatesError] = useState('');
  const [comparisonGroupId, setComparisonGroupId] = useState<string | null>(null);
  const [comparisonPage, setComparisonPage] = useState(0);
  const representativeRetryId = useRef<string | null>(null);
  const separationRetry = useRef<{ groupId: string; photoId: string } | null>(null);
  const comparisonIdentity = useRef(comparisonGroupId);
  comparisonIdentity.current = comparisonGroupId;
  const comparisonRequest = useRef(0);
  const candidatesRevision = useRef<string | null>(null);
  const returnComparisonId = useRef<string | null>(null);
  const clearComparison = useCallback(() => {
    comparisonRequest.current += 1; candidatesRevision.current = null; representativeRetryId.current = null; separationRetry.current = null;
    setComparisonMode(false); setCandidates(null); setCandidatesLoading(false); setCandidatesError('');
    setComparisonGroupId(null); setComparisonPage(0); returnComparisonId.current = null;
  }, []);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const input = fileInput.current;
    const cancelled = () => { if (input === fileInput.current) { setPickerPending(false); recoveringSelection.current = false; } };
    input?.addEventListener('cancel', cancelled);
    return () => input?.removeEventListener('cancel', cancelled);
  }, [pickerGeneration]);
  const needsNickname = !!remote?.album && remote.members.find(value => value.id === remote.userId)?.nickname === null;
  const activeMember = members.find(m => m.id === member) ?? { id: member, name: '나', color: '#c5d6c4' };
  const similarIds = useMemo(() => {
    const known = new Set(photos.filter(photo => photo.albumId === remote?.album?.id && !isTrashed(photo)).map(photo => photo.id));
    return new Set((candidates?.groups ?? []).flatMap(group => {
      const ids = group.photoIds.filter(id => known.has(id));
      return ids.length >= 2 ? ids : [];
    }));
  }, [photos, candidates, remote?.album?.id]);
  const stacks = useMemo(() => buildPhotoStacks(photos, candidates?.groups ?? []), [photos, candidates]);
  const filteredPhotos = useMemo(() => photos.filter(p => matchesFilters(p, filters, member, similarIds)), [photos, filters, member, similarIds]);
  const visible = useMemo(() => stacks.map(stack => stack.representative).filter(p => matchesFilters(p, filters, member, similarIds)), [stacks, filters, member, similarIds]);
  const downloadReady = !inTrash;
  const normalizedDownloadIds = useMemo(() => downloadIds === null ? null : representativeDownloadIds(downloadIds, stacks), [downloadIds, stacks]);
  const stacksByPhoto = useMemo(() => new Map(stacks.map(stack => [stack.representative.id, stack])), [stacks]);
  const visibleIds = useMemo(() => visible.map(photo => photo.id), [visible]);
  const selectedPhotos = visible.filter(p => selected.has(p.id));
  const totalSize = photos.reduce((sum, p) => sum + p.size, 0);
  const duplicateCount = filterPhotos(stacks.map(stack => stack.representative), 'duplicates', member, similarIds).length;
  const queuePages = Math.max(1, Math.ceil(queuedFiles.length / 32));
  const visibleQueuePage = Math.min(queuePage, queuePages - 1);
  const uploadStatus = uploadPhase === 'preparing' ? '사진 준비 중'
    : uploadPhase === 'finishing' ? '사진 목록 갱신 중'
    : uploadPhase ? '사진 업로드 중'
    : queuedFiles.length ? (error || rejectedFiles.size ? '업로드 중단' : '업로드 일시정지')
    : '업로드 완료';
  const remainingUploads = uploadSummary ? uploadSummary.total - uploadSummary.done : 0;
  const queuedValid = useMemo(() => !busy && queuedFiles.length > 0 && queuedFiles.every(file => {
    try { if (rejectedFiles.has(file)) return false; if (remote) sharedApi.validateSharedFiles([file]); else validateLocalFile(file); return true; }
    catch { return false; }
  }), [busy, queuedFiles, rejectedFiles, remote]);
  const downloadPhotos = useMemo(() => {
    if (!normalizedDownloadIds?.length) return [];
    const byId = new Map(photos.map(photo => [photo.id, photo]));
    return normalizedDownloadIds.map(id => byId.get(id)).filter((photo): photo is Photo => !!photo);
  }, [normalizedDownloadIds, photos]);
  const downloadSize = downloadPhotos.reduce((sum, photo) => sum + photo.size, 0);
  const downloadParts = useMemo(() => splitArchiveItems(downloadPhotos), [downloadPhotos]);
  const downloadEpoch = sourceEpoch.current;
  const candidateGroups = useMemo(() => (candidates?.groups ?? []).map(group => {
    const ids = new Set(group.photoIds);
    const matches = filteredPhotos.filter(photo => photo.albumId === remote?.album?.id && ids.has(photo.id));
    return { id: group.id, photos: matches };
  }).filter(group => group.photos.length >= 2), [candidates, filteredPhotos, remote?.album?.id]);
  const comparisonPhotos = stacks.find(stack => stack.id === comparisonGroupId)?.photos ?? [];
  useEffect(() => {
    if (comparisonGroupId && comparisonPhotos.length < 2) setComparisonGroupId(null);
  }, [comparisonGroupId, comparisonPhotos.length]);
  const pendingPhotos = photos.filter(p => !isTrashed(p) && p.requestedBy.includes(member) && !p.receivedBy.includes(member));

  useEffect(() => {
    let active = true;
    const epoch = sourceEpoch.current;
    loadPhotos(preferences.filters.includes('trash')).then(value => { if (active && epoch === sourceEpoch.current) setPhotos(value); }).catch(() => { if (active && epoch === sourceEpoch.current) setError('보관함을 열지 못했어요. 브라우저의 사이트 저장소 허용 여부를 확인해 주세요.'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    try { savePreferences({ member: localMember, filters, columns }); }
    catch { setError('화면 설정을 저장하지 못했어요. 사이트 저장소를 확인해 주세요.'); }
  }, [localMember, filters, columns]);
  useEffect(() => { setSelected(new Set()); }, [localMember, filters]);
  useEffect(() => {
    const resize = () => { const max = gridColumnLimit(); setMaxColumns(max); setColumns(value => Math.min(value, max)); };
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  useEffect(() => {
    let active = true;
    const epoch = sourceEpoch.current;
    void (async () => {
      try {
        if (isAccountSignedOut() || initialAuthError || localStorage.getItem(RESUME_KEY) !== '1' || !await server.hasIdentity()) return;
        const result = await sharedApi.listAlbums();
        if (active && epoch === sourceEpoch.current) { sourceEpoch.current += 1; setPhotos([]); setRemote({ ...result, album: null, members: [] }); }
      } catch (reason) {
        if (!active || epoch !== sourceEpoch.current) return;
        if (reason instanceof ApprovalRequired) { setApprovalCode(reason.accountCode); setManagerOpen(true); }
        else setError(reason instanceof Error ? reason.message : '연결 실패');
      }
    })();
    return () => { active = false; };
  }, [initialAuthError]);

  const approvalDenied = useCallback((reason: ApprovalRequired) => {
    sourceEpoch.current += 1;
    clearComparison();
    originalReads.clear(); thumbnailCache.clear();
    setApprovalCode(reason.accountCode);
    setRemote(null); setPhotos([]); setSelected(new Set()); setProcessingPhotoId(null);
    setSelectionMode(false); setViewerId(null); setDownloadIds(null); setInviteLink('');
    setQueuedFiles([]); setRejectedFiles(new Set()); setProgress(null); setUploadSummary(null); setQueueOpen(false); setQueuePage(0); uploadStop.current = true; setUploadPhase(null); setPickerPending(false);
    retryAction.current = null; setNotice(''); setError(''); setManagerOpen(true); setLocalMode(false);
  }, [clearComparison]);

  const activeAlbumId = remote?.album?.id;
  useEffect(() => {
    recoveringSelection.current = false;
    setRecoveryAvailable(remote?.userId && activeAlbumId ? loadUploadRecovery({ userId: remote.userId, albumId: activeAlbumId }) : null);
  }, [remote?.userId, activeAlbumId]);
  const albumIdentity = useRef(activeAlbumId);
  albumIdentity.current = activeAlbumId;
  useEffect(() => {
    clearComparison();
    return () => { comparisonRequest.current += 1; };
  }, [activeAlbumId, clearComparison]);
  const visionRevision = photos.map(photo => `${photo.id}:${photo.processing?.vision?.state ?? ''}`).sort().join('|');
  const loadCandidates = useCallback(async (showComparison = true) => {
    if (!activeAlbumId || inTrash || operation.current) return;
    const request = ++comparisonRequest.current;
    const epoch = sourceEpoch.current;
    const revision = mutationEpoch.current;
    candidatesRevision.current = visionRevision;
    if (showComparison) { setComparisonMode(true); setCandidates(null); setComparisonGroupId(null); }
    setCandidatesLoading(true); setCandidatesError('');
    try {
      const result = await sharedApi.getSimilarPhotos(activeAlbumId);
      if (request !== comparisonRequest.current || epoch !== sourceEpoch.current || revision !== mutationEpoch.current || albumIdentity.current !== activeAlbumId || operation.current) return;
      setCandidates(result);
    } catch (reason) {
      if (request !== comparisonRequest.current || epoch !== sourceEpoch.current || albumIdentity.current !== activeAlbumId) return;
      if (reason instanceof ApprovalRequired) approvalDenied(reason);
      else setCandidatesError(reason instanceof Error ? reason.message : '비교 후보 조회 실패');
    } finally {
      if (request === comparisonRequest.current) setCandidatesLoading(false);
    }
  }, [activeAlbumId, inTrash, visionRevision, approvalDenied]);
  const wantsCandidates = !!activeAlbumId && !inTrash;
  useEffect(() => {
    if (!activeAlbumId || busy || !wantsCandidates || candidatesLoading || candidatesRevision.current === visionRevision) return;
    void loadCandidates(false);
  }, [activeAlbumId, busy, wantsCandidates, candidatesLoading, visionRevision, loadCandidates]);
  const hasProcessing = !inTrash && photos.some(photo => photo.processing && Object.values(photo.processing).some(job => job.state === 'pending' || job.state === 'running'));
  useEffect(() => {
    if (!activeAlbumId || !hasProcessing) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const epoch = sourceEpoch.current;
    const poll = async () => {
      if (!active || epoch !== sourceEpoch.current || albumIdentity.current !== activeAlbumId) return;
      if (!operation.current) {
        const revision = mutationEpoch.current;
        try {
          const result = await sharedApi.getAlbum(activeAlbumId);
          if (!active || epoch !== sourceEpoch.current || albumIdentity.current !== activeAlbumId) return;
          if (!operation.current && revision === mutationEpoch.current) {
            setRemote(previous => previous?.album?.id === activeAlbumId ? { ...previous, album: result.album, members: result.members } : previous);
            setPhotos(result.photos.map(photo => ({ ...photo, albumId: activeAlbumId })));
            if (!result.photos.some(photo => photo.processing && Object.values(photo.processing).some(job => job.state === 'pending' || job.state === 'running'))) return;
          }
        } catch (reason) {
          if (!active || epoch !== sourceEpoch.current || albumIdentity.current !== activeAlbumId) return;
          if (reason instanceof ApprovalRequired) { approvalDenied(reason); return; }
          setError(reason instanceof Error ? reason.message : '처리 상태 조회 실패');
        }
      }
      if (active) timer = setTimeout(() => { void poll(); }, 4000);
    };
    timer = setTimeout(() => { void poll(); }, 4000);
    return () => { active = false; if (timer !== undefined) clearTimeout(timer); };
  }, [activeAlbumId, hasProcessing, approvalDenied]);

  async function mutate(action: () => Promise<Photo[] | void>, success?: string, changesSource = false, retryable = false) {
    if (operation.current) return;
    clearComparison();
    mutationEpoch.current += 1;
    operation.current = true; setBusy(true); setError(''); retryAction.current = retryable ? action : null;
    if (changesSource) sourceEpoch.current += 1;
    const epoch = sourceEpoch.current;
    try {
      const next = await action();
      if (epoch === sourceEpoch.current) {
        if (next) setPhotos(next);
        retryAction.current = null;
        if (success) setNotice(success);
      }
    } catch (reason) {
      if (reason instanceof ApprovalRequired) approvalDenied(reason);
      else if (epoch === sourceEpoch.current && reason instanceof ServerError && reason.status === 410 &&
        activeAlbumId && activeDeadline != null && reason.message.includes('album expired')) expireAlbum(activeAlbumId);
      else if (epoch === sourceEpoch.current) setError(reason instanceof Error ? reason.message : '저장하지 못했어요. 저장 공간과 브라우저 설정을 확인해 주세요.');
    }
    finally { operation.current = false; setBusy(false); }
  }
  async function upload(source: FileList | File[], resume = false) {
    if (!source.length || inTrash || operation.current || busy || loading || !resume && queuedFiles.length > 0) return;
    const uploadEpoch = sourceEpoch.current;
    const previous = resume ? uploadSummary : null;
    let baseDone = previous?.done ?? 0;
    let baseBytes = previous?.bytes ?? 0;
    const total = baseDone + source.length;
    uploadStop.current = false; setStopRequested(false); setQueuePage(0); setUploadFailure(null);
    if (!resume) { setRejectedFiles(new Set()); setQueueOpen(false); }
    // Commit feedback before reading file entries or validating a large batch.
    flushSync(() => {
      setPickerPending(false); setUploadPhase('preparing'); setQueuedFiles([]);
      setProgress({ done: baseDone, total });
      setUploadSummary({ done: baseDone, total, bytes: baseBytes, totalBytes: previous?.totalBytes ?? 0 });
    });
    const afterPaint = () => new Promise<void>(resolve => {
      let frame = 0;
      let paintTimer = 0;
      const finish = () => {
        cancelAnimationFrame(frame); window.clearTimeout(paintTimer);
        window.clearTimeout(fallback); resolve();
      };
      // Hidden tabs may suspend animation frames; never leave an upload waiting on one.
      const fallback = window.setTimeout(finish, 100);
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => { paintTimer = window.setTimeout(finish, 0); });
      });
    });
    try { await mutate(async () => {
      await afterPaint();
      let files: File[] = [];
      let startingPhotos = photos;
      for (const file of source) {
        files.push(file);
        if (files.length % 32 === 0) await afterPaint();
      }
      if (uploadEpoch !== sourceEpoch.current) return [];
      const recoveryScope = remote?.album ? { userId: remote.userId, albumId: remote.album.id } : null;
      let manifest = recoveryScope && (resume || recoveringSelection.current) ? loadUploadRecovery(recoveryScope) : null;
      if (recoveringSelection.current && recoveryScope && manifest) {
        setRecoveryChecked(0);
        const latest = await sharedApi.getAlbum(recoveryScope.albumId);
        if (uploadEpoch !== sourceEpoch.current) return [];
        const active = latest.photos.filter(photo => !isTrashed(photo) && photo.contributors.includes(recoveryScope.userId));
        manifest = retainActiveCompletions(manifest, active);
        const matcher = createRecoveryMatcher(manifest);
        const remaining: File[] = [];
        for (const [index, file] of files.entries()) {
          if (uploadEpoch !== sourceEpoch.current) return [];
          const completed = await matcher.consume(file);
          if (uploadEpoch !== sourceEpoch.current) return [];
          if (completed) { baseDone += 1; baseBytes += file.size; }
          else remaining.push(file);
          setRecoveryChecked(index + 1);
          if ((index + 1) % 16 === 0) await afterPaint();
        }
        if (uploadEpoch !== sourceEpoch.current) return [];
        setRecoveryChecked(null);
        files = remaining;
        startingPhotos = latest.photos.map(photo => ({ ...photo, albumId: recoveryScope.albumId }));
        setPhotos(startingPhotos);
      }
      recoveringSelection.current = false;
      if (recoveryScope) {
        try {
          manifest = manifest ? { ...manifest, plannedCount: Math.max(manifest.plannedCount, manifest.completed.reduce((sum, entry) => sum + entry.count, 0) + files.length) } : createUploadRecovery(files.length || 1);
          saveUploadRecovery(recoveryScope, manifest);
        } catch { manifest = null; }
      }
      if (!files.length) {
        if (recoveryScope) clearUploadRecovery(recoveryScope);
        setRecoveryAvailable(null); setUploadSummary({ done: baseDone, total: baseDone, bytes: baseBytes, totalBytes: baseBytes });
        return recoveryScope ? await refreshAlbum(recoveryScope.albumId) : photos;
      }
      setQueuedFiles(files);
      setRejectedFiles(new Set(files.filter(file => {
        try { if (remote) sharedApi.validateSharedFiles([file]); else validateLocalFile(file); return false; }
        catch { return true; }
      })));
      const totalBytes = baseBytes + files.reduce((sum, file) => sum + file.size, 0);
      setUploadSummary({ done: baseDone, total, bytes: baseBytes, totalBytes });
      setUploadPhase('uploading');
      await afterPaint();
      if (uploadEpoch !== sourceEpoch.current) return [];
      if (remote) {
        if (!remote.album) throw new Error('먼저 공유보관함을 만들거나 선택해 주세요.');
        const completedIndices = new Set<number>();
        let committedPhotos = startingPhotos;
        let bytes = baseBytes;
        try {
          const result = await sharedApi.uploadSharedPhotos(remote.album.id, files, (done, event) => {
            if (uploadEpoch !== sourceEpoch.current) return;
            completedIndices.add(event.index);
            bytes += files[event.index]!.size;
            if (manifest && recoveryScope) {
              try { manifest = addRecoveryCompletion(manifest, event.photo); saveUploadRecovery(recoveryScope, manifest); }
              catch { /* optional recovery cannot fail an acknowledged upload */ }
            }
            setProgress({ done: baseDone + done, total });
            setUploadSummary({ done: baseDone + done, total, bytes, totalBytes });
            setQueuedFiles(files.filter((_, index) => !completedIndices.has(index)));
            committedPhotos = mergeUploadedPhoto(committedPhotos, { ...event.photo, albumId: remote.album!.id });
            setPhotos(committedPhotos);
          }, reason => { if (uploadEpoch === sourceEpoch.current && reason instanceof ApprovalRequired) approvalDenied(reason); }, { shouldStop: () => uploadStop.current || uploadEpoch !== sourceEpoch.current });
          if (result.interrupted) return committedPhotos;
          setNotice(`${result.added}장 추가 · 중복 ${result.duplicates}장`);
        } catch (reason) {
          if (reason instanceof ApprovalRequired) throw reason;
          setUploadFailure(reason instanceof ServerError && reason.status === 507 ? 'capacity' : reason instanceof ServerError && (reason.status === 0 || reason.status >= 500) ? 'connection' : 'file');
          if (reason instanceof ServerError && [400, 413, 415, 507].includes(reason.status) && sharedApi.getUploadFailureIndex(reason) !== undefined) {
            const rejected = files[sharedApi.getUploadFailureIndex(reason)!];
            if (rejected) setRejectedFiles(previous => new Set([...previous, rejected]));
          }
          // Uploads commit per file: reflect successful earlier files even on a later failure.
          try { const partial = await refreshAlbum(remote.album.id); if (uploadEpoch === sourceEpoch.current) setPhotos(partial); } catch (refreshError) { if (refreshError instanceof ApprovalRequired) throw refreshError; }
          throw reason;
        }
        if (recoveryScope) clearUploadRecovery(recoveryScope);
        setRecoveryAvailable(null); setQueuedFiles([]); setUploadPhase('finishing');
        retryAction.current = () => refreshAlbum(remote.album!.id);
        return await refreshAlbum(remote.album.id);
      }
      files.forEach(validateLocalFile);
      let added = 0; let duplicates = 0; let currentPhotos = photos;
      let uploadedBytes = baseBytes;
      for (let index = 0; index < files.length; index += 1) {
        if (uploadStop.current || uploadEpoch !== sourceEpoch.current) return currentPhotos;
        const result = await importPhotos([files[index]!], member);
        added += result.added; duplicates += result.duplicates; currentPhotos = result.photos;
        if (uploadEpoch !== sourceEpoch.current) return currentPhotos;
        setPhotos(currentPhotos); setProgress({ done: baseDone + index + 1, total }); setQueuedFiles(files.slice(index + 1));
        uploadedBytes += files[index]!.size;
        setUploadSummary({ done: baseDone + index + 1, total, bytes: uploadedBytes, totalBytes });
      }
      setQueuedFiles([]);
      setNotice(`${added}장 추가 · 중복 ${duplicates}장`);
      return currentPhotos;
    }); } finally {
      setRecoveryChecked(null); setUploadPhase(null); setProgress(null);
      // A recovery lookup or hash can fail before a resumable queue exists.
      if (recoveringSelection.current && uploadEpoch === sourceEpoch.current) setUploadSummary(null);
      recoveringSelection.current = false;
    }
  }
  function showRejectedUploads() {
    const first = queuedFiles.findIndex(file => rejectedFiles.has(file));
    if (first < 0) return;
    flushSync(() => { setQueueOpen(true); setQueuePage(Math.floor(first / 32)); });
    const queue = queueRegion.current;
    queue?.querySelector<HTMLElement>('[data-rejected]')?.scrollIntoView({ block: 'nearest' });
    queue?.querySelector<HTMLButtonElement>('.queue-toolbar > button')?.focus({ preventScroll: true });
    queue?.scrollIntoView({ block: 'start' });
  }
  function removeQueuedFile(index: number) {
    const file = queuedFiles[index];
    if (!file || busy) return;
    if (queuedFiles.length === 1) { clearUploadQueue(); return; }
    if (rejectedFiles.size === 1 && rejectedFiles.has(file)) { setError(''); setUploadFailure(null); }
    setQueuedFiles(current => current.filter((_, i) => i !== index));
    setRejectedFiles(current => { const next = new Set(current); next.delete(file); return next; });
    setUploadSummary(current => current && current.total > 1 ? { ...current, total: current.total - 1, totalBytes: current.totalBytes - file.size } : null);
  }
  function removeRejectedFiles() {
    if (busy) return;
    const remaining = queuedFiles.filter(file => !rejectedFiles.has(file));
    if (!remaining.length) { clearUploadQueue(); return; }
    const removed = queuedFiles.filter(file => rejectedFiles.has(file));
    setQueuedFiles(remaining); setRejectedFiles(new Set()); setError(''); setUploadFailure(null);
    setUploadSummary(current => current && current.total > removed.length ? { ...current, total: current.total - removed.length, totalBytes: current.totalBytes - removed.reduce((sum, file) => sum + file.size, 0) } : null);
  }
  function clearUploadQueue() {
    if (busy) return;
    if (remote?.album) clearUploadRecovery({ userId: remote.userId, albumId: remote.album.id });
    setRecoveryAvailable(null); setQueuedFiles([]); setRejectedFiles(new Set()); setUploadSummary(null); setQueueOpen(false); setQueuePage(0); setError('');
  }
  function openFilePicker() {
    if (!fileInput.current || inTrash || operation.current || busy || loading || pickerPending || queuedFiles.length > 0) return;
    pickerSource.current = { epoch: sourceEpoch.current, albumId: remote?.album?.id, local: localMode };
    flushSync(() => { setPickerPending(true); setPickerGeneration(value => value + 1); });
    try { fileInput.current.click(); }
    catch { setPickerPending(false); recoveringSelection.current = false; }
  }
  function onFiles(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    if (input !== fileInput.current) return;
    const source = pickerSource.current;
    setPickerPending(false);
    // Keep a stale picker context across navigation until its eventual event arrives.
    pickerSource.current = null;
    if (source && (source.epoch !== sourceEpoch.current || source.albumId !== remote?.album?.id || source.local !== localMode)) {
      input.value = ''; return;
    }
    const files = input.files;
    if (files?.length) void upload(files).finally(() => { if (input.files === files) input.value = ''; });
  }
  function drop(event: DragEvent) { event.preventDefault(); setDragging(false); void upload(Array.from(event.dataTransfer.files)); }
  function toggleFilter(filter: PhotoFilter) {
    if (loading || browsingBusy || busy && (filter === 'trash' || inTrash)) return;
    if (filter === 'trash') { void changeTrashView(!inTrash, inTrash ? ['all'] : ['trash']); return; }
    if (inTrash) { void changeTrashView(false, [filter]); return; }
    if (filter === 'all') { setFilters(['all']); return; }
    setFilters(previous => {
      const next = previous.filter(f => f !== 'all');
      const result = next.includes(filter) ? next.filter(f => f !== filter) : [...next, filter];
      return result.length ? result : ['all'];
    });
  }
  function canManagePhoto(photo: Photo): boolean {
    return remote?.album?.ownerId === member || photo.contributors.includes(member);
  }
  async function changeTrashView(trashed: boolean, nextFilters: PhotoFilter[]) {
    if (operation.current || busy || loading) return;
    const epoch = sourceEpoch.current + 1;
    const albumId = remote?.album?.id;
    await mutate(async () => {
      if (epoch !== sourceEpoch.current || albumId !== albumIdentity.current) throw new Error('보관함 변경');
      if (albumId) {
        const result = await sharedApi.getAlbum(albumId, trashed);
        if (epoch !== sourceEpoch.current || albumIdentity.current !== albumId) return photos;
        clearTransient(); originalReads.clear(); setFilters(nextFilters);
        setRemote(previous => previous?.album?.id === albumId ? { ...previous, album: result.album, members: result.members } : previous);
        return result.photos.map(photo => ({ ...photo, albumId }));
      }
      const next = await loadPhotos(trashed);
      if (epoch !== sourceEpoch.current) return photos;
      clearTransient(); originalReads.clear(); setFilters(nextFilters);
      return next;
    }, undefined, true, true);
  }
  async function moveToTrash(ids: string[], trashed: boolean) {
    if (!ids.length || operation.current || busy || loading) return;
    const targets = new Set(ids);
    const epoch = sourceEpoch.current + 1;
    const albumId = remote?.album?.id;
    if (ids.some(id => { const photo = photos.find(value => value.id === id); return !photo || !canManagePhoto(photo); })) return;
    await mutate(async () => {
      if (epoch !== sourceEpoch.current || albumId !== albumIdentity.current) throw new Error('보관함 변경');
      if (albumId) await sharedApi.setSharedTrashState(albumId, ids, trashed);
      else await setTrashState(ids, member, trashed);
      if (epoch !== sourceEpoch.current || albumId !== albumIdentity.current) return photos;
      // The write committed. Remove immediately even if a later metadata request fails.
      clearTransient(true); originalReads.clear();
      return photos.filter(photo => !targets.has(photo.id));
    }, undefined, true, true);
  }
  function selectPhoto(id: string) { setSelected(previous => { const next = new Set(previous); if (next.has(id)) next.delete(id); else next.add(id); return next; }); }
  async function resolveDownloadPhotos(ids: string[]): Promise<Photo[]> {
    if (inTrash) throw new Error('휴지통');
    if (!activeAlbumId) return representativeDownloadIds(ids, stacks).map(id => photos.find(photo => photo.id === id)).filter((photo): photo is Photo => !!photo);
    const albumId = activeAlbumId; const epoch = sourceEpoch.current;
    const result = await sharedApi.getAlbum(albumId);
    if (epoch !== sourceEpoch.current || albumIdentity.current !== albumId) throw new Error('보관함 변경');
    const latest: Photo[] = result.photos.filter(photo => !isTrashed(photo)).map(photo => ({ ...photo, albumId }));
    let fresh: SimilarPhotos;
    try { fresh = await sharedApi.getSimilarPhotos(albumId); }
    catch (reason) {
      if (epoch !== sourceEpoch.current || albumIdentity.current !== albumId) throw new Error('보관함 변경', { cause: reason });
      // Candidate availability must not prevent retrieval of explicitly selected originals.
      // Authorization, missing resources and conflict responses still fail closed.
      if (!(reason instanceof ServerError) || !(reason.status === 0 || reason.status >= 500 && reason.status < 600)) throw reason;
      comparisonRequest.current += 1;
      candidatesRevision.current = latest.map(photo => `${photo.id}:${photo.processing?.vision?.state ?? ''}`).sort().join('|');
      setRemote(previous => previous?.album?.id === albumId ? { ...previous, album: result.album, members: result.members } : previous);
      setPhotos(latest); setCandidates(null); setCandidatesLoading(false); setCandidatesError(reason.message);
      const activeIds = new Set(latest.map(photo => photo.id));
      setSelected(previous => new Set([...previous].filter(id => activeIds.has(id))));
      return [...new Set(ids)].map(id => latest.find(photo => photo.id === id)).filter((photo): photo is Photo => !!photo);
    }
    if (epoch !== sourceEpoch.current || albumIdentity.current !== albumId) throw new Error('보관함 변경');
    const knownIds = new Set(latest.map(photo => photo.id));
    if (fresh.groups.some(group => group.representativeId && !knownIds.has(group.representativeId))) throw new ServerError(409, '사진 목록 변경');
    const currentStacks = buildPhotoStacks(latest, fresh.groups);
    comparisonRequest.current += 1;
    candidatesRevision.current = latest.map(photo => `${photo.id}:${photo.processing?.vision?.state ?? ''}`).sort().join('|');
    setRemote(previous => previous?.album?.id === albumId ? { ...previous, album: result.album, members: result.members } : previous);
    setPhotos(latest); setCandidates(fresh); setCandidatesLoading(false); setCandidatesError('');
    setSelected(previous => new Set(representativeDownloadIds([...previous], currentStacks)));
    return representativeDownloadIds(ids, currentStacks).map(id => latest.find(photo => photo.id === id)).filter((photo): photo is Photo => !!photo);
  }
  async function download(photo: Photo) {
    if (!downloadReady) return;
    const requestedId = photo.id; const epoch = sourceEpoch.current;
    await mutate(async () => {
      const target = (await resolveDownloadPhotos([requestedId]))[0];
      if (!target) throw new Error('다운로드할 사진 없음');
      const blob = await originalBlob(target);
      if (epoch !== sourceEpoch.current || isAccountSignedOut() && !!target.albumId) throw new Error('보관함 변경');
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url; anchor.download = target.name;
      document.body.append(anchor); anchor.click(); anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      return downloadState([target.id], 'requested');
    });
  }
  async function downloadState(ids: string[], state: 'requested' | 'received' | 'reset'): Promise<Photo[]> {
    if (!remote?.album) return setDownloadState(ids, member, state);
    await sharedApi.setSharedDownloadState(remote.album.id, ids, state);
    return refreshAlbum(remote.album.id);
  }
  async function refreshAlbum(id: string, trashed = inTrash): Promise<Photo[]> {
    const epoch = sourceEpoch.current;
    clearComparison();
    const result = await sharedApi.getAlbum(id, trashed);
    if (epoch !== sourceEpoch.current || isAccountSignedOut()) throw new Error('보관함 변경');
    if (remote?.album?.id !== id) setPhotos([]);
    setRemote(previous => previous ? { ...previous, album: result.album, members: result.members } : previous);
    return result.photos.map(photo => ({ ...photo, albumId: id }));
  }
  async function retryPhotoProcessing(photo: Photo, kind: ProcessingKind) {
    if (!photo.albumId) return;
    await mutate(async () => {
      await sharedApi.retryProcessing(photo.albumId!, photo.id, kind);
      return refreshAlbum(photo.albumId!);
    });
  }
  const clearTransient = useCallback((keepUploads = false) => {
    clearComparison(); thumbnailCache.clear(); setMemberRemoval(null); recoveringSelection.current = false; setPickerPending(false); setProcessingPhotoId(null);
    setSelectionMode(false); setSelected(new Set()); setViewerId(null); setDownloadIds(null); setInviteLink(''); setNotice(''); setCopied(false);
    if (!keepUploads) { setQueuedFiles([]); setRejectedFiles(new Set()); setProgress(null); setUploadSummary(null); setQueueOpen(false); setQueuePage(0); uploadStop.current = true; }
  }, [clearComparison]);
  const [retentionNow, setRetentionNow] = useState(Date.now);
  const activeDeadline = remote?.album?.expiresAt;
  const albumList = remote?.albums;
  const availableAlbums = (albumList ?? []).filter(album =>
    album.id === activeAlbumId || album.expiresAt == null || album.expiresAt > retentionNow);
  const expireAlbum = useCallback((id: string) => {
    if (albumIdentity.current !== id) return;
    sourceEpoch.current += 1; retryAction.current = null;
    clearTransient(); originalReads.clear(); setPhotos([]); setManagerOpen(false);
    setUploadPhase(null); setError('보관 기간 종료');
    setRemote(previous => previous?.album?.id === id
      ? { ...previous, album: null, members: [], albums: previous.albums.filter(item => item.id !== id) }
      : previous);
    // Another device may have extended the album. Never retain the old originals while checking.
    const epoch = sourceEpoch.current;
    void sharedApi.listAlbums().then(result => {
      if (epoch !== sourceEpoch.current || isAccountSignedOut()) return;
      const renewed = result.albums.find(item => item.id === id && item.expiresAt != null && item.expiresAt > Date.now());
      if (!renewed) return;
      setRemote(previous => previous?.userId === result.userId && !previous.albums.some(item => item.id === id)
        ? { ...previous, albums: [renewed, ...previous.albums] } : previous);
      setError(current => current === '보관 기간 종료' ? '' : current);
    }).catch(reason => {
      if (epoch === sourceEpoch.current && reason instanceof ApprovalRequired) approvalDenied(reason);
    });
  }, [clearTransient, approvalDenied]);
  useEffect(() => {
    if (activeDeadline == null && !albumList?.some(item => item.expiresAt != null)) return;
    let timer: number;
    function tick() {
      window.clearTimeout(timer);
      const now = Date.now();
      setRetentionNow(now);
      if (activeAlbumId && activeDeadline != null && activeDeadline <= now) {
        expireAlbum(activeAlbumId);
        return;
      }
      // Wake at the next countdown boundary, including the exact expiry instant.
      let delay = Infinity;
      for (const album of albumList ?? []) {
        const deadline = album.id === activeAlbumId ? activeDeadline : album.expiresAt;
        if (deadline != null && deadline > now) delay = Math.min(delay, (deadline - now) % DAY_MS || DAY_MS);
      }
      if (activeDeadline != null && activeDeadline > now) delay = Math.min(delay, (activeDeadline - now) % DAY_MS || DAY_MS);
      if (Number.isFinite(delay)) timer = window.setTimeout(tick, delay);
    }
    tick();
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('pageshow', tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('pageshow', tick);
    };
  }, [activeAlbumId, activeDeadline, albumList, expireAlbum]);

  const clearAccountScreen = useCallback(() => {
    sourceEpoch.current += 1; retryAction.current = null; uploadStop.current = true;
    clearTransient(); originalReads.clear(); setRemote(null); setPhotos([]); setApprovalCode(null);
    setLocalMode(false); setManagerOpen(false); setError(''); setUploadPhase(null);
    setIncomingInvite(false); setInviteToken(''); autoJoinAttempted.current = true;
    try { localStorage.removeItem(RESUME_KEY); } catch { /* optional resume */ }
    history.replaceState(null, '', location.pathname + location.search);
  }, [clearTransient]);
  function signOut() {
    try { logoutAccount(); } catch { /* current tab is still suspended */ }
    finally { clearAccountScreen(); }
  }
  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if (event.key === ACCOUNT_SIGNED_OUT_KEY && event.newValue === 'true') {
        server.suspendSession(); clearAccountScreen();
      }
    };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, [clearAccountScreen]);
  async function switchGoogleAccount() {
    signOut();
    await mutate(async () => { resumeAccount(); await beginGoogleAuth(); return []; });
  }
  function googleButton(link = false) {
    if (!GOOGLE_LOGIN_ENABLED) return null;
    return <button className="button google-auth" aria-label={link ? 'Google 연결' : 'Google로 로그인'} disabled={busy || loading} onClick={() => {
      void mutate(async () => {
        resumeAccount();
        await beginGoogleAuth(link ? remote?.userId : undefined, inviteToken);
        return photos;
      });
    }}><img src={googleSignInIcon} width="40" height="40" alt="" /><span>{link ? 'Google 연결' : 'Google로 로그인'}</span></button>;
  }
  async function connectShared(passkey = false) {
    if (loading) return;
    await mutate(async () => {
      const epoch = sourceEpoch.current;
      resumeAccount();
      if (passkey) await signInWithPasskey();
      const result = await sharedApi.listAlbums();
      if (epoch !== sourceEpoch.current || isAccountSignedOut()) return [];
      setApprovalCode(null);
      setRemote({ ...result, album: null, members: [] });
      clearTransient();
      autoJoinAttempted.current = false; setInviteFailure(null);
      setLocalMode(false); setManagerOpen(incomingInvite);
      try { localStorage.setItem(RESUME_KEY, '1'); } catch { /* optional resume */ }
      return [];
    }, '연결했어요. 보관함을 만들거나 초대 코드로 참여해 주세요.', true);
  }
  async function selectAlbum(id: string) {
    if (!id) return;
    await mutate(async () => { clearTransient(id === activeAlbumId); return refreshAlbum(id); }, undefined, false, true);
  }
  useEffect(() => {
    const acceptNotification = () => {
      const album = notificationAlbum(location.hash);
      if (album) setPendingNotificationAlbum(album);
    };
    window.addEventListener('hashchange', acceptNotification);
    return () => window.removeEventListener('hashchange', acceptNotification);
  }, []);
  useEffect(() => {
    if (!pendingNotificationAlbum || !remote?.userId || busy || loading || incomingInvite) return;
    const id = pendingNotificationAlbum;
    setPendingNotificationAlbum(null);
    void mutate(async () => {
      clearTransient();
      const result = await refreshAlbum(id, false);
      setFilters(['all']); setLocalMode(false); setManagerOpen(false);
      if (notificationAlbum(location.hash) === id) history.replaceState(null, '', location.pathname + location.search);
      return result;
    }, undefined, false, true);
  }, [pendingNotificationAlbum, remote?.userId, busy, loading, incomingInvite]);
  async function removeMember() {
    if (!remote?.album || !memberRemoval) return;
    const albumId = remote.album.id; const target = memberRemoval.id; const ownId = remote.userId;
    const epoch = sourceEpoch.current;
    await mutate(async () => {
      await sharedApi.removeAlbumMember(albumId, target);
      if (epoch !== sourceEpoch.current) return [];
      setMemberRemoval(null); setInviteLink(''); setInviteExpires(0);
      if (target === ownId) {
        clearTransient(); setPhotos([]); setRemote(previous => previous ? { ...previous, album: null, members: [], albums: previous.albums.filter(album => album.id !== albumId) } : null); setManagerOpen(false);
        const result = await sharedApi.listAlbums();
        if (epoch !== sourceEpoch.current) return [];
        setRemote({ ...result, album: null, members: [] }); setManagerOpen(false); return [];
      }
      setRemote(previous => previous ? { ...previous, members: previous.members.filter(member => member.id !== target) } : null);
      return refreshAlbum(albumId);
    });
  }
  function openManager(view: ManagerView) {
    const today = defaultAlbumName();
    const previousSuggestion = suggestedTitle.current;
    setAlbumTitle(current => current === previousSuggestion ? today : current);
    suggestedTitle.current = today;
    const ownName = remote?.members.find(value => value.id === remote.userId)?.nickname ?? '';
    setNickname(ownName); setOwnerNickname(ownName); setManagerView(view); setManagerOpen(true);
  }
  function returnToAlbums() {
    sourceEpoch.current += 1; retryAction.current = null; setError('');
    setRemote(previous => previous ? {
      ...previous, album: null, members: [],
      albums: previous.albums.map(item => previous.album?.id === item.id ? previous.album : item),
    } : null);
    setPhotos([]); clearTransient(); setManagerOpen(false);
  }
  async function extendRetention() {
    const album = remote?.album;
    if (!album || album.ownerId !== remote.userId || album.expiresAt == null ||
        album.extendedAt != null || album.expiresAt <= Date.now()) return;
    const epoch = sourceEpoch.current;
    await mutate(async () => {
      let updated: Album;
      try { updated = await sharedApi.extendAlbum(album.id); }
      catch (reason) {
        if (epoch !== sourceEpoch.current) return;
        if (reason instanceof ServerError && reason.status === 410) { expireAlbum(album.id); return; }
        if (!(reason instanceof ServerError && reason.status === 409)) throw reason;
        // Another device may already have used the one extension.
        updated = (await sharedApi.getAlbum(album.id, inTrash)).album;
      }
      if (epoch !== sourceEpoch.current || updated.id !== album.id) return;
      setRemote(previous => previous?.album?.id === album.id ? {
        ...previous, album: updated, albums: previous.albums.map(item => item.id === album.id ? updated : item),
      } : previous);
    });
  }
  async function createSharedAlbum() {
    const ownName = ownerNickname.trim();
    if (!ownName || [...ownName].length > 24 || /\p{Cc}/u.test(ownerNickname)) { setError('닉네임 확인 필요'); return; }
    await mutate(async () => {
      const album = await sharedApi.createAlbum(albumTitle.trim(), ownName);
      const result = await sharedApi.listAlbums();
      setRemote(previous => previous ? { ...previous, albums: result.albums } : previous);
      const loaded = await refreshAlbum(album.id, false); setFilters(['all']);
      clearTransient(); setManagerOpen(false);
      suggestedTitle.current = defaultAlbumName(); setAlbumTitle(suggestedTitle.current);
      return loaded;
    }, '새 공유보관함을 만들었어요. 초대 링크로 친구들을 불러보세요.');
  }
  const joinSharedAlbum = useCallback(async () => {
    if (operation.current || loading) return;
    operation.current = true; mutationEpoch.current += 1; sourceEpoch.current += 1;
    const epoch = sourceEpoch.current;
    setBusy(true); setError(''); setInviteFailure(null); clearComparison();
    try {
      const token = inviteTokenFromInput(inviteToken);
      if (!token) throw new ServerError(404, '초대 없음');
      const album = await sharedApi.joinInvite(token);
      if (epoch !== sourceEpoch.current) return;
      const result = await sharedApi.listAlbums();
      if (epoch !== sourceEpoch.current) return;
      const loaded = await sharedApi.getAlbum(album.id);
      if (epoch !== sourceEpoch.current) return;
      setRemote({ ...result, album: loaded.album, members: loaded.members });
      setPhotos(loaded.photos.map(photo => ({ ...photo, albumId: album.id })));
      setLocalMode(false); setApprovalCode(null); clearTransient();
      setManagerOpen(false); setIncomingInvite(false); setInviteToken(''); setFilters(['all']);
      history.replaceState(null, '', location.pathname + location.search);
      try { localStorage.setItem(RESUME_KEY, '1'); } catch { /* optional resume */ }
    } catch (reason) {
      if (epoch !== sourceEpoch.current) return;
      if (reason instanceof ApprovalRequired) approvalDenied(reason);
      else {
        const failure = reason instanceof ServerError && [404, 410].includes(reason.status) ? 'invalid' : reason instanceof ServerError && reason.status === 409 ? 'full' : 'retry';
        setInviteFailure(failure);
        if (failure === 'invalid') setInviteToken('');
        setError(failure === 'invalid' ? '초대 없음' : failure === 'full' ? 'member limit reached' : '초대 참여 실패');
        setManagerOpen(true);
      }
    } finally { operation.current = false; setBusy(false); }
  }, [inviteToken, loading, clearComparison, clearTransient, approvalDenied]);
  useEffect(() => {
    if (!incomingInvite || !remote?.userId || busy || loading || autoJoinAttempted.current) return;
    autoJoinAttempted.current = true;
    void joinSharedAlbum();
  }, [incomingInvite, remote?.userId, busy, loading, joinSharedAlbum]);
  useEffect(() => {
    const acceptLink = () => {
      const token = new URLSearchParams(location.hash.slice(1)).get('invite');
      if (token === null) return;
      sourceEpoch.current += 1; autoJoinAttempted.current = false;
      setInviteToken(token); setIncomingInvite(true); setInviteFailure(null); setError('');
      clearTransient(); setManagerOpen(true);
    };
    window.addEventListener('hashchange', acceptLink);
    return () => window.removeEventListener('hashchange', acceptLink);
  }, [clearTransient]);
  function dismissManager() {
    if (busy) return;
    setManagerOpen(false);
    if (incomingInvite) {
      autoJoinAttempted.current = true; setIncomingInvite(false); setInviteToken(''); setInviteFailure(null); setError('');
      history.replaceState(null, '', location.pathname + location.search);
    }
  }
  async function invite(renew = false) {
    if (!remote?.album) return;
    if (!renew && inviteLink && inviteExpires > Date.now()) {
      setManagerView('invite'); setManagerOpen(true); return;
    }
    await mutate(async () => {
      const result = await sharedApi.createInvite(remote.album!.id);
      setInviteLink(inviteShareUrl(result.token)); setInviteExpires(result.expiresAt); setCopied(false); setManagerView('invite'); setManagerOpen(true);
      return photos;
    });
  }
  async function shareInvite() {
    if (!inviteLink || !navigator.share) return;
    try { await navigator.share({ title: `포갬 - ${remote?.album?.title ?? ''}`, url: inviteLink }); }
    catch (reason) { if (!(reason instanceof DOMException && reason.name === 'AbortError')) setError('초대 공유 실패'); }
  }
  async function returnLocal() {
    await mutate(async () => {
      const local = await loadPhotos(inTrash);
      setRemote(null); setApprovalCode(null); clearTransient(); setManagerOpen(false); setLocalMode(true);
      setIncomingInvite(false); autoJoinAttempted.current = true;
      try { localStorage.removeItem(RESUME_KEY); } catch { /* optional resume */ }
      return local;
    }, undefined, true);
  }

  async function saveNickname() {
    if (!activeAlbumId) return;
    const value = nickname.trim();
    if (!value || [...value].length > 24 || /\p{Cc}/u.test(nickname)) { setError('닉네임 확인 필요'); return; }
    await mutate(async () => {
      await sharedApi.setMemberNickname(activeAlbumId, value);
      const next = await refreshAlbum(activeAlbumId); setNickname(value); return next;
    });
  }
  async function chooseRepresentative(photoId: string) {
    if (!activeAlbumId || inTrash || !comparisonGroupId || operation.current) return;
    const albumId = activeAlbumId; const groupId = comparisonGroupId; representativeRetryId.current = photoId; separationRetry.current = null;
    const epoch = sourceEpoch.current; operation.current = true; mutationEpoch.current += 1; comparisonRequest.current += 1; candidatesRevision.current = visionRevision; setCandidatesLoading(false); setBusy(true); setError('');
    try {
      await sharedApi.setRepresentative(albumId, groupId, photoId);
      if (epoch !== sourceEpoch.current || albumIdentity.current !== albumId) return;
      representativeRetryId.current = null;
      setCandidates(previous => previous ? { ...previous, groups: previous.groups.map(group => group.id === groupId ? { ...group, representativeId: photoId } : group) } : previous);
      setSelected(previous => {
        const old = candidates?.groups.find(group => group.id === groupId);
        if (!old || !old.photoIds.some(id => previous.has(id))) return previous;
        return new Set([...previous].filter(id => !old.photoIds.includes(id)).concat(photoId));
      });
    } catch (reason) {
      if (epoch !== sourceEpoch.current) return;
      if (reason instanceof ApprovalRequired) approvalDenied(reason);
      else if (reason instanceof ServerError && reason.status === 409) {
        representativeRetryId.current = null; candidatesRevision.current = null;
        setComparisonGroupId(null); setCandidates(null); setCandidatesError(''); setError('사진 묶음 변경');
      } else setError(reason instanceof Error ? reason.message : '대표사진 변경 실패');
    } finally { operation.current = false; setBusy(false); }
  }
  async function separatePhoto(photoId: string, groupId = comparisonGroupId) {
    if (!activeAlbumId || inTrash || !groupId || operation.current) return;
    const albumId = activeAlbumId;
    const oldGroup = candidates?.groups.find(group => group.id === groupId);
    separationRetry.current = { groupId, photoId }; representativeRetryId.current = null;
    const epoch = sourceEpoch.current;
    operation.current = true; mutationEpoch.current += 1; comparisonRequest.current += 1;
    candidatesRevision.current = visionRevision; setCandidatesLoading(false); setBusy(true); setError('');
    try {
      const fresh = await sharedApi.excludeSimilarPhoto(albumId, groupId, photoId);
      if (epoch !== sourceEpoch.current || albumIdentity.current !== albumId) return;
      separationRetry.current = null; setCandidates(fresh); setCandidatesError('');
      const latestStacks = buildPhotoStacks(photos, fresh.groups);
      setSelected(previous => new Set(representativeDownloadIds([...previous], latestStacks)));
      // Closing or enlarging a photo while the request runs must not reopen this dialog.
      if (comparisonIdentity.current === groupId) {
        const remaining = new Set(oldGroup?.photoIds.filter(id => id !== photoId));
        const next = fresh.groups.find(group => group.photoIds.some(id => remaining.has(id)));
        setComparisonGroupId(next?.id ?? null); setComparisonPage(0);
      }
      if (returnComparisonId.current === groupId) returnComparisonId.current = null;
    } catch (reason) {
      if (epoch !== sourceEpoch.current || albumIdentity.current !== albumId) return;
      if (reason instanceof ApprovalRequired) approvalDenied(reason);
      else if (reason instanceof ServerError && reason.status === 409) {
        separationRetry.current = null; candidatesRevision.current = null;
        setComparisonGroupId(null); setCandidates(null); setCandidatesError(''); setError('사진 묶음 변경');
      } else setError(reason instanceof Error ? reason.message : '사진 분리 실패');
    } finally { operation.current = false; setBusy(false); }
  }
  async function downloadBatch(partIds?: string[], partNumber?: number) {
    if (!downloadReady) return;
    const ids = [...(partIds ?? downloadIds ?? [])]; const epoch = sourceEpoch.current;
    if (!ids.length) return;
    await mutate(async () => {
      const batch = await resolveDownloadPhotos(ids);
      if (!batch.length) throw new Error('다운로드할 사진 없음');
      validateArchiveSize(batch.map(photo => photo.size));
      setProgress({ done: 0, total: batch.length });
      try {
        const entries: { name: string; blob: Blob }[] = [];
        for (const photo of batch) {
          entries.push({ name: photo.name, blob: await originalBlob(photo) });
          if (epoch !== sourceEpoch.current || isAccountSignedOut() && !!photo.albumId) throw new Error('보관함 변경');
          setProgress({ done: entries.length, total: batch.length });
        }
        const blob = batch.length === 1 ? entries[0]!.blob : await createPhotoArchive(entries);
        if (epoch !== sourceEpoch.current || isAccountSignedOut() && !!activeAlbumId) throw new Error('보관함 변경');
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a'); anchor.href = url;
        anchor.download = batch.length === 1 ? batch[0]!.name : partNumber ? `phogaem-${String(partNumber).padStart(2, '0')}.zip` : 'phogaem.zip';
        document.body.append(anchor); anchor.click(); anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
        setRequestedDownloadIds(previous => new Set([...previous, ...batch.map(photo => photo.id)]));
        return downloadState(batch.map(photo => photo.id), 'requested');
      } finally { setProgress(null); }
    });
  }
  function loginActions() {
    return <div className="login-options">
      {googleButton()}
      <button className="button secondary" disabled={busy || loading || !passkeySupported()} onClick={() => void connectShared(true)}>
        <Icon name="lock" />패스키로 로그인
      </button>
      {!passkeySupported() && <small>이 브라우저에서는 패스키를 사용할 수 없어요.</small>}
      {approvalCode === null && <button className={GOOGLE_LOGIN_ENABLED ? 'button secondary' : 'button primary'} disabled={busy || loading} onClick={() => void connectShared()}>
        <Icon name="user" />기기 계정으로 계속
      </button>}
      {approvalCode === null && <small>새 계정은 관리자 승인 후 참여할 수 있어요.</small>}
    </div>;
  }
  function errorControl() {
    if (!error) return null;
    return <div className="failure-controls" role="group" aria-label="작업 실패"><Icon name="alert" /><span role="alert">{visibleError(error)}</span>
      {retryAction.current && <button className="icon-button" aria-label="재시도" disabled={busy} onClick={() => { const action = retryAction.current; if (action) void mutate(action, undefined, false, true); }}><Icon name="retry" /></button>}

      <button className="icon-button" aria-label="오류 닫기" onClick={() => setError('')}><Icon name="close" /></button></div>;
  }

  return <ApprovalContext.Provider value={approvalDenied}><div className="app-shell" onDragOver={event => { if (!localMode && !remote?.album) return; event.preventDefault(); if (event.dataTransfer.types.includes('Files')) setDragging(true); }}>
    <header className="site-header"><a className="brand" href={import.meta.env.BASE_URL} aria-label="포갬 홈"><span className="brand-mark"><i /><i /></span><span>phogaem<span className="brand-dot">.</span></span></a><div className="header-right">
      {localMode && <button className="text-button" onClick={() => { sourceEpoch.current += 1; retryAction.current = null; setError(''); setLocalMode(false); setPhotos([]); clearTransient(); }} disabled={busy}>보관함</button>}
      {remote && <button className="account-button" aria-label="계정" disabled={busy} onClick={() => openManager('account')}><Icon name="user" /><span>계정</span></button>}
      {(remote || localMode) && <span className="avatar" style={{ background: activeMember.color }}>{activeMember.name.slice(0, 1)}</span>}
    </div></header>
    <div className="visually-hidden" role="status" aria-live="polite">{notice}</div>
    <main aria-busy={busy || loading}>
      {(remote || localMode) && <section className="album-heading" aria-labelledby="album-title"><div><h1 id="album-title">{remote?.album?.title ?? (localMode ? '기기 보관함' : '보관함')}</h1>
        {(remote?.album || localMode) && <div className="album-stats"><div className="avatar-stack" aria-label="참여자">{members.map(m => <span key={m.id} className="avatar" aria-label={m.name} style={{ background: m.color }}>{m.name.slice(0, 1)}</span>)}</div><span>{photos.length}</span><span>·</span><span>{formatBytes(totalSize)}</span></div>}
      </div>{(localMode || remote?.album) && <button className="button primary" onClick={openFilePicker} disabled={busy || loading || inTrash || queuedFiles.length > 0}><Icon name="plus" />올리기</button>}</section>}
      {remote?.album && activeDeadline != null && <section className="retention-bar" aria-label="보관 기간">
        <ExpiryDate expiresAt={activeDeadline} now={retentionNow} />
        {remote.album.extendedAt != null
          ? <span className="retention-used" role="status">연장 완료</span>
          : remote.album.ownerId === remote.userId && <button className="button secondary" disabled={busy || loading}
            onClick={() => void extendRetention()}>7일 무료 연장</button>}
      </section>}
      {!remote && !localMode ? <section className="entry-surface" aria-label="로그인">
        <img className="entry-art" src={tripIllustration} width="480" height="390" alt="" />
        <div className="entry-actions">
          <h1>여행 사진 보관함</h1>
          <span className="entry-summary">친구들과 사진을 모으고 필요한 원본만 받아요.</span>
          {!managerOpen && errorControl()}
          {loading && <span className="loading-dot" role="status" aria-label="불러오는 중" />}
          {approvalCode !== null
            ? <button className="button primary" disabled={busy} onClick={() => setManagerOpen(true)}>승인 상태 확인</button>
            : loginActions()}
          <button className="text-button local-entry" aria-label="기기 보관함" disabled={busy} onClick={() => void returnLocal()}>
            <Icon name="image" />기기 보관함 <span>이 브라우저에서만</span><Icon name="right" />
          </button>
        </div>
      </section> : remote && !remote.album ? <section aria-label="여행 보관함 목록">
        <div className="list-actions"><button className="button primary" disabled={busy} onClick={() => openManager('create')}><Icon name="plus" />새 보관함</button><button className="button secondary" disabled={busy} onClick={() => openManager('join')}><Icon name="arrow" />초대 참여</button><button className="icon-button" aria-label="보관함 목록 새로고침" disabled={busy} onClick={() => void connectShared()}><Icon name="retry" /></button></div>
        {!managerOpen && errorControl()}<div className="album-grid">{availableAlbums.map(album => <button className="album-card" key={album.id} disabled={busy} onClick={() => void selectAlbum(album.id)}><Icon name="layers" size={36} /><strong>{album.title}</strong>{album.expiresAt == null ? <time>{new Date(album.createdAt).toLocaleDateString('ko-KR')}</time> : <ExpiryDate expiresAt={album.expiresAt} now={retentionNow} />}</button>)}</div>
      </section> : <>
        <div className="shared-toolbar">{remote ? <>
          <nav className="album-navigation" aria-label="보관함 이동"><button className="button secondary library-list-button" disabled={busy} onClick={returnToAlbums}><Icon name="layers" />보관함 목록</button><select aria-label="공유보관함 선택" value={remote.album?.id ?? ''} disabled={busy} onChange={event => void selectAlbum(event.target.value)}>{availableAlbums.map(album => <option key={album.id} value={album.id}>{album.title}</option>)}</select></nav>
          <div className="album-actions" role="group" aria-label="보관함 작업">{(!remote.album?.ownerId || remote.album.ownerId === remote.userId) && <button className="button secondary invite-button" disabled={busy} onClick={() => void invite()}><Icon name="invite" />친구 초대</button>}<button className="button secondary" disabled={busy} onClick={() => openManager('settings')}><Icon name="settings" />보관함 설정</button></div>
        </> : <><select aria-label="미리보기 사용자" value={localMember} disabled={busy} onChange={event => { sourceEpoch.current += 1; retryAction.current = null; setError(''); clearTransient(); setLocalMember(event.target.value); }}>{MEMBERS.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select><button className="text-button" disabled={busy || inTrash || photos.length > 0} onClick={() => void mutate(seedDemo)}>샘플</button></>}</div>
        {!managerOpen && !downloadIds && !needsNickname && !comparisonGroupId && errorControl()}
        {recoveryAvailable && !inTrash && !queuedFiles.length && !uploadPhase && <section className="upload-recovery" aria-label="중단된 업로드">
          <div className="recovery-copy"><strong>중단된 업로드</strong><span>같은 파일을 다시 선택하면 이미 올린 원본은 건너뛰어요.</span></div>
          <output>{recoveryAvailable.completed.reduce((sum, entry) => sum + entry.count, 0)}/{recoveryAvailable.plannedCount}</output><button className="button secondary" disabled={busy || loading} onClick={() => { recoveringSelection.current = true; openFilePicker(); }}>다시 선택</button><button className="icon-button" aria-label="업로드 복구 기록 지우기" disabled={busy} onClick={clearUploadQueue}><Icon name="close" /></button></section>}
        {queuedFiles.length > 0 && <section ref={queueRegion} className="upload-queue" aria-label="업로드 파일">
          <div className="queue-toolbar">{uploadFailure && <span role="img" aria-label={uploadFailure === 'connection' ? '연결 실패' : uploadFailure === 'capacity' ? '보관함 용량 초과' : '파일 확인 필요'}><Icon name={uploadFailure === 'connection' ? 'retry' : uploadFailure === 'capacity' ? 'layers' : 'alert'} /></span>}<button className="text-button" aria-label="대기열" aria-expanded={queueOpen} aria-controls="upload-files" onClick={() => setQueueOpen(value => !value)}><Icon name={error ? 'alert' : 'layers'} />대기열 <output>{queuedFiles.length}</output>{rejectedFiles.size > 0 && <span role="img" aria-label="제외할 파일"><Icon name="alert" />{rejectedFiles.size}</span>}</button>
            {!busy && <div className="queue-actions">{rejectedFiles.size > 0 && <button className="button secondary" onClick={removeRejectedFiles}><Icon name="minus" />제외 <span>{rejectedFiles.size}</span></button>}<button className="icon-button" aria-label="대기열 비우기" onClick={clearUploadQueue}><Icon name="close" /></button><button className="button secondary" disabled={!queuedValid} onClick={() => void upload(queuedFiles, true)}><Icon name={error ? 'retry' : 'play'} />{error ? '다시 올리기' : '계속'}</button></div>}
          </div>
          {queueOpen && <div id="upload-files"><div className="queue-files">{queuedFiles.slice(visibleQueuePage * 32, (visibleQueuePage + 1) * 32).map((file, index) => <div className="queue-item" key={`${visibleQueuePage}:${index}:${file.name}`} data-rejected={rejectedFiles.has(file) || undefined}><Icon name={rejectedFiles.has(file) ? 'alert' : 'image'} /><span>{file.name}</span><span>{formatBytes(file.size)}{rejectedFiles.has(file) && remote && file.size > (isVideo(file) ? sharedApi.SHARED_MAX_VIDEO_SIZE : sharedApi.SHARED_MAX_FILE_SIZE) && <> / {formatBytes(isVideo(file) ? sharedApi.SHARED_MAX_VIDEO_SIZE : sharedApi.SHARED_MAX_FILE_SIZE)}</>}</span>{!busy && <button className="icon-button" aria-label={`${file.name} 대기열에서 제거`} onClick={() => removeQueuedFile(visibleQueuePage * 32 + index)}><Icon name="close" /></button>}</div>)}</div>
            {queuePages > 1 && <nav className="queue-pagination" aria-label="대기열 페이지"><button className="icon-button" aria-label="이전 파일" disabled={visibleQueuePage === 0} onClick={() => setQueuePage(visibleQueuePage - 1)}><Icon name="left" /></button><output>{visibleQueuePage + 1}/{queuePages}</output><button className="icon-button" aria-label="다음 파일" disabled={visibleQueuePage + 1 >= queuePages} onClick={() => setQueuePage(visibleQueuePage + 1)}><Icon name="right" /></button></nav>}
          </div>}
        </section>}
        <section className="library" aria-label="사진 보관함"><div className="library-top"><span>{photos.length}</span><div className="library-tools">{remote?.album && <div className="photo-tools" role="group" aria-label="사진 도구"><button className="text-button" aria-pressed={comparisonMode} disabled={busy || inTrash} onClick={() => { if (comparisonMode) clearComparison(); else void loadCandidates(); }}><Icon name="sparkles" size={17} />비교</button><button className="icon-button" aria-label="새로고침" disabled={busy} onClick={() => void selectAlbum(remote.album!.id)}><Icon name="retry" /></button>{PUSH_ENABLED && <AlbumNotifications key={`${remote.userId}:${remote.album.id}`} albumId={remote.album.id} userId={remote.userId} active={!busy && !loading} onError={reason => { if (reason instanceof ApprovalRequired) approvalDenied(reason); else setError(reason instanceof Error ? reason.message : '알림 설정 실패'); }} />}</div>}<button className="text-button" disabled={!pendingPhotos.length || busy} onClick={() => setDownloadIds(pendingPhotos.map(p => p.id))}><Icon name="download" size={16} />다운로드 기록 {pendingPhotos.length > 0 && <span>{pendingPhotos.length}</span>}</button></div></div>
          <div className="filter-row"><div className="filter-chips" aria-label="사진 필터">{FILTERS.map(filter => <button key={filter.id} className={`filter-chip ${filters.includes(filter.id) ? 'active' : ''}`} aria-label={filter.label} aria-pressed={filters.includes(filter.id)} disabled={loading || browsingBusy || busy && (filter.id === 'trash' || inTrash)} onClick={() => toggleFilter(filter.id)}>{({ all: '전체', others: '내 사진 제외', mine: '내 사진', unreceived: '받은 사진 제외', duplicates: '중복', trash: '휴지통' })[filter.id]}{filter.id === 'duplicates' && duplicateCount > 0 && <span>{duplicateCount}</span>}</button>)}</div></div>
          <div className="selection-row"><label className="select-all"><input type="checkbox" aria-label="현재 사진 전체 선택" checked={visible.length > 0 && visible.every(p => selected.has(p.id))} disabled={!visible.length || browsingBusy} onChange={event => setSelected(event.target.checked ? new Set(visible.map(p => p.id)) : new Set())} />전체 선택</label><div className="selection-tools"><span>{visible.length}</span><button className="text-button" aria-label="사진 선택" aria-pressed={selectionMode} disabled={browsingBusy || !visible.length} onClick={() => setSelectionMode(value => !value)}>{selectionMode ? '완료' : '선택'}</button><div className="grid-zoom"><button className="icon-button" aria-label="사진 확대" disabled={browsingBusy || columns <= 2} onClick={() => setColumns(value => Math.max(2, value - 1))}><Icon name="plus" size={16} /></button><output aria-label="한 줄 사진 수">{columns}</output><button className="icon-button" aria-label="사진 축소" disabled={browsingBusy || columns >= maxColumns} onClick={() => setColumns(value => Math.min(maxColumns, value + 1))}><Icon name="minus" size={16} /></button></div></div></div>
          {!comparisonMode && remote?.album && (candidatesLoading ? <div role="status" aria-label="중복 후보 불러오는 중"><span className="loading-dot" /></div> : candidatesError ? <div className="failure-controls" role="group" aria-label="중복 후보 불러오기 실패"><Icon name="alert" /><span role="alert">{visibleError(candidatesError)}</span><button className="icon-button" aria-label="재시도" disabled={busy} onClick={() => void loadCandidates(false)}><Icon name="retry" /></button></div> : null)}
          {comparisonMode && remote?.album ? <section className="similar-board" aria-label="비교 후보" aria-busy={candidatesLoading}>
            <header className="similar-board-header"><h2>비교</h2><div className="candidate-counts"><output aria-label="비교 후보 수">{candidates ? candidateGroups.length : '—'}</output>{candidates && <><span role="img" aria-label={`분석 완료 ${candidates.analyzed}`}><Icon name="check" size={16} />{candidates.analyzed}</span>{candidates.pending > 0 && <span role="img" aria-label={`분석 대기 ${candidates.pending}`}><Icon name="clock" size={16} />{candidates.pending}</span>}{candidates.failed > 0 && <span role="img" aria-label={`분석 실패 ${candidates.failed}`}><Icon name="alert" size={16} />{candidates.failed}</span>}</>}<button className="icon-button" aria-label="후보 새로고침" disabled={busy || candidatesLoading} onClick={() => void loadCandidates()}><Icon name="retry" /></button></div></header>
            {candidatesLoading ? <div className="empty-state" role="status" aria-label="비교 후보 불러오는 중"><span className="loading-dot" /></div> : candidatesError ? <div className="failure-controls" role="group" aria-label="비교 후보 불러오기 실패"><Icon name="alert" /><span role="alert">{visibleError(candidatesError)}</span><button className="icon-button" aria-label="재시도" disabled={busy} onClick={() => void loadCandidates()}><Icon name="retry" /></button></div> : candidateGroups.length > 0 ? <div className="candidate-grid">{candidateGroups.map((group, index) => <button className="candidate-group" key={group.id} aria-label={`비교 후보 ${index + 1} 열기`} onClick={() => { setComparisonPage(0); setComparisonGroupId(group.id); }}><div className="candidate-previews">{group.photos.slice(0, 4).map(photo => <div key={photo.id}><Preview photo={photo} thumbnailOnly /></div>)}</div><span><Icon name="layers" size={16} /><output>{group.photos.length}</output></span></button>)}</div> : <div className="empty-state"><Icon name="layers" size={48} />{candidates && <output>0</output>}{candidates && candidates.groups.length > 0 && <button className="button secondary" onClick={() => toggleFilter('all')}>필터 초기화</button>}</div>}
          </section> : loading ? <div className="empty-state" aria-label="보관함 불러오는 중"><span className="loading-dot" /></div> : photos.length === 0 ? <div className="empty-state"><Icon name={inTrash ? "trash" : "image"} size={56} />{!inTrash && <button className="button primary" aria-label="첫 사진 올리기" disabled={busy || queuedFiles.length > 0} onClick={openFilePicker}><Icon name="plus" />올리기</button>}</div> : !visible.length ? <div className="empty-state"><Icon name="image" size={48} /><button className="button secondary" onClick={() => toggleFilter('all')}>필터 초기화</button></div> : <PhotoGrid ids={visibleIds} selected={selected} onSelectionChange={setSelected} selectionMode={selectionMode} disabled={browsingBusy || loading || !!viewerId || !!processingPhotoId || !!comparisonGroupId || managerOpen || needsNickname || !!downloadIds} columns={columns} maxColumns={maxColumns} onColumnsChange={setColumns}>{visible.map(photo => <PhotoCard key={photo.id} photo={photo} member={member} members={members} selectionMode={selectionMode} selected={selected.has(photo.id)} onSelect={() => selectPhoto(photo.id)} onView={() => { if (selectionMode) { selectPhoto(photo.id); return; } const stack = stacks.find(value => value.representative.id === photo.id); if (!uploadPhase && stack && stack.photos.length > 1) { setComparisonPage(0); setComparisonGroupId(stack.id); } else setViewerId(photo.id); }} stackCount={stacksByPhoto.get(photo.id)?.photos.length} stackPhotos={stacksByPhoto.get(photo.id)?.photos} busy={browsingBusy} onProcessing={() => setProcessingPhotoId(photo.id)} />)}{!inTrash && <button className="add-card" aria-label="사진 더 올리기" disabled={busy || queuedFiles.length > 0} onClick={openFilePicker}><Icon name="plus" size={32} /></button>}</PhotoGrid>}
        </section>
      </>}
    </main>
    {pickerPending && !uploadPhase && <aside className="upload-status picker-status" role="status" aria-label="사진 준비 중"><span className="upload-spinner" aria-hidden="true" /><button className="icon-button" aria-label="선택 취소" onClick={() => { pickerSource.current = { epoch: -1, albumId: undefined, local: false }; setPickerPending(false); recoveringSelection.current = false; }}><Icon name="close" /></button></aside>}
    {uploadSummary && !pickerPending && <aside className="upload-status batch-status" role="status" aria-label={uploadStatus}>
      <div className="batch-meters">
        <div className="batch-phase">
          <strong>{uploadPhase && stopRequested ? '일시정지 중' : recoveryChecked !== null ? '원본 확인 중' : uploadStatus}</strong>
          {recoveryChecked !== null ? <span>{recoveryChecked}/{uploadSummary.total} 확인</span>
            : !uploadPhase && rejectedFiles.size ? <span className="batch-invalid">{rejectedFiles.size}개 확인 필요</span>
            : remainingUploads > 0 && <span>{remainingUploads}개 남음</span>}
        </div>
        <progress aria-label="업로드 진행" max={Math.max(1, uploadSummary.total)} value={recoveryChecked ?? (uploadPhase === 'preparing' ? undefined : uploadSummary.done)} />
        <div><output aria-label="완료 파일">{uploadSummary.done}/{uploadSummary.total}</output>
          {uploadPhase !== 'preparing' && <output aria-label="완료 용량">{formatBytes(uploadSummary.bytes)} / {formatBytes(uploadSummary.totalBytes)}</output>}
        </div>
      </div>
      {uploadPhase ? <button className="batch-action" aria-label="업로드 일시정지" disabled={stopRequested || uploadPhase === 'finishing'} onClick={() => { uploadStop.current = true; setStopRequested(true); }}><Icon name="pause" />일시정지</button>
        : rejectedFiles.size ? <button className="batch-action" onClick={showRejectedUploads}><Icon name="alert" />파일 확인</button>
        : queuedFiles.length ? <button className="batch-action" aria-label={error ? '남은 파일 다시 올리기' : '업로드 계속'} disabled={busy || !queuedValid} onClick={() => void upload(queuedFiles, true)}><Icon name={error ? 'retry' : 'play'} />{error ? '다시 올리기' : '계속'}</button>
        : <button className="icon-button" aria-label="업로드 상태 닫기" onClick={() => setUploadSummary(null)}><Icon name="close" /></button>}
    </aside>}
    {processingPhotoId && photos.some(photo => photo.id === processingPhotoId) && <Modal label="처리 상태" onClose={() => setProcessingPhotoId(null)} className="download-dialog processing-dialog"><header className="dialog-header"><h2>처리 상태</h2><button className="icon-button" aria-label="처리 상태 닫기" onClick={() => setProcessingPhotoId(null)}><Icon name="close" /></button></header>{photos.filter(photo => photo.id === processingPhotoId).map(photo => <div className="processing-details" key={photo.id}>{(['thumbnail', 'vision'] as const).map(kind => { const job = photo.processing?.[kind]; return job && <ProcessingIndicator key={kind} photo={photo} kind={kind} job={job} disabled={busy} onRetry={() => { setProcessingPhotoId(null); void retryPhotoProcessing(photo, kind); }} />; })}</div>)}</Modal>}
    {needsNickname && <Modal label="닉네임 설정" onClose={() => {}} className="download-dialog"><header className="dialog-header"><h2>닉네임</h2></header>{errorControl()}<form className="member-name-form" onSubmit={event => { event.preventDefault(); void saveNickname(); }}><label htmlFor="member-nickname">닉네임<input id="member-nickname" aria-label="닉네임" value={nickname} onChange={event => setNickname(event.target.value)} maxLength={24} required disabled={busy} autoComplete="nickname" autoFocus /></label><button className="button primary" disabled={busy || !nickname.trim()}>완료</button></form></Modal>}
    <input key={pickerGeneration} ref={fileInput} className="visually-hidden" type="file" multiple accept="image/*,video/*" aria-label="사진 파일 선택" onChange={onFiles} />
    {selectedPhotos.length > 0 && (localMode || remote?.album) && <aside className="download-tray" aria-label="선택한 사진"><div className="tray-count"><span>{selectedPhotos.length}</span><small>{formatBytes(selectedPhotos.reduce((sum, photo) => sum + photo.size, 0))}</small></div><div className="tray-actions"><button className="text-button" onClick={() => setSelected(new Set())}>선택 해제</button><button className="button secondary" aria-label={inTrash ? "선택 복원" : "휴지통으로 이동"} disabled={busy || !selectedPhotos.every(canManagePhoto)} onClick={() => void moveToTrash(selectedPhotos.map(photo => photo.id), !inTrash)}><Icon name={inTrash ? "retry" : "trash"} />{inTrash ? "복원" : "휴지통"}</button>{!inTrash && <button className="button primary" aria-label="선택 다운로드" onClick={() => setDownloadIds(selectedPhotos.map(photo => photo.id))} disabled={busy || !downloadReady}><Icon name="download" /><span><span className="mobile-save">저장·</span>다운로드</span></button>}</div></aside>}
    {dragging && <div className="drop-overlay" aria-label="사진 업로드" onDragOver={event => event.preventDefault()} onDragLeave={() => setDragging(false)} onDrop={drop}><Icon name="plus" size={64} /></div>}
    {comparisonGroupId && comparisonPhotos.length >= 2 && !viewerId && <Comparison key={comparisonGroupId} photos={comparisonPhotos} initialPage={comparisonPage} representativeId={stacks.find(stack => stack.id === comparisonGroupId)?.representative.id} onRepresentative={id => void chooseRepresentative(id)} onSeparate={id => void separatePhoto(id)} failure={error ? <div className="failure-controls" role="group" aria-label={separationRetry.current ? "사진 분리 실패" : "대표사진 변경 실패"}><Icon name="alert" /><strong role="alert">{visibleError(error)}</strong>{(separationRetry.current || representativeRetryId.current) && <button className="icon-button" aria-label="재시도" disabled={busy} onClick={() => { const retry = separationRetry.current; if (retry) void separatePhoto(retry.photoId, retry.groupId); else if (representativeRetryId.current) void chooseRepresentative(representativeRetryId.current); }}><Icon name="retry" /></button>}<button className="icon-button" aria-label="오류 닫기" onClick={() => setError('')}><Icon name="close" /></button></div> : null} selected={selected} selectedCount={selectedPhotos.length} busy={busy} onSelect={id => selectPhoto(representativeDownloadIds([id], stacks)[0] ?? id)} onClose={() => setComparisonGroupId(null)} onView={(id, page) => { setComparisonPage(page); returnComparisonId.current = comparisonGroupId; setComparisonGroupId(null); setViewerId(id); }} onDownload={() => { setComparisonGroupId(null); returnComparisonId.current = null; setDownloadIds(selectedPhotos.map(photo => photo.id)); }} />}
    {viewerId && visible.length > 0 && <Viewer photos={returnComparisonId.current ? stacks.find(stack => stack.id === returnComparisonId.current)?.photos ?? photos.filter(photo => photo.id === viewerId) : visible} initialId={viewerId} busy={busy} trashMode={inTrash} canManage={canManagePhoto} onTrash={id => void moveToTrash([id], !inTrash)} onClose={() => { setViewerId(null); if (returnComparisonId.current) { setComparisonGroupId(returnComparisonId.current); returnComparisonId.current = null; } }} onDownload={id => { setViewerId(null); returnComparisonId.current = null; setDownloadIds(representativeDownloadIds([id], stacks)); }} onNotice={setNotice} />}
    {downloadIds && <Modal label="선택 사진 다운로드" onClose={() => { if (!busy) setDownloadIds(null); }} className="download-dialog export-dialog"><header className="dialog-header"><h2>저장 및 다운로드</h2><button className="icon-button" disabled={busy} aria-label="다운로드 창 닫기" onClick={() => setDownloadIds(null)}><Icon name="close" /></button></header>
      {errorControl()}
      {downloadReady && downloadPhotos.length > 0 && <PhotoSharePanel
        key={JSON.stringify([downloadEpoch, member, activeAlbumId, normalizedDownloadIds])}
        photos={downloadPhotos} busy={busy} run={mutate} read={originalBlob} resolve={resolveDownloadPhotos}
        current={() => downloadEpoch === sourceEpoch.current && (!activeAlbumId || !isAccountSignedOut())}
        record={ids => downloadState(ids, 'requested')}
        confirm={ids => downloadState(ids, 'received')} member={member}
      />}
      {downloadParts.length <= 1 ? <button className="button primary batch-download" disabled={busy || !downloadReady || !normalizedDownloadIds?.length} onClick={() => void downloadBatch()}><Icon name="download" />일괄 다운로드 <span>{downloadPhotos.length > 1 ? 'ZIP' : '원본'} · {downloadPhotos.length}개</span></button> : <div className="download-parts" role="group" aria-label="나눠 받기">{downloadParts.map((part, index) => {
        const requested = part.every(photo => requestedDownloadIds.has(photo.id));
        return <button key={part.map(photo => photo.id).join(':')} className="button secondary download-part" disabled={busy || !downloadReady} aria-label={`${index + 1}/${downloadParts.length} 묶음 ${requested ? '다시 다운로드' : '다운로드'}`} onClick={() => void downloadBatch(part.map(photo => photo.id), index + 1)}><Icon name={requested ? 'retry' : 'download'} /><strong>{index + 1}/{downloadParts.length}</strong><span>{part.length}</span><span>{formatBytes(part.reduce((sum, photo) => sum + photo.size, 0))}</span>{requested && <span className="visually-hidden">다운로드 요청됨</span>}</button>;
      })}</div>}<div className="download-capacity"><span>{formatBytes(downloadSize)}</span>{downloadParts.length > 1 && <span>{downloadParts.length} 묶음</span>}{downloadParts.length === 1 && (normalizedDownloadIds?.length ?? 0) > 1 && <span>/ {formatBytes(MAX_ARCHIVE_BYTES)}</span>}</div>
      {busy && progress && <div className="queue-progress"><progress value={progress.done} max={progress.total} aria-label="다운로드 진행" /><output>{progress.done}/{progress.total}</output></div>}
      <div className="download-list">{downloadPhotos.map(photo => <div key={photo.id} className="download-item"><div className="download-thumb"><Preview photo={photo} thumbnailOnly /></div><div className="download-item-info"><strong>{photo.name}</strong><small>{formatBytes(photo.size)}</small><span role="img" aria-label={photo.receivedBy.includes(member) ? '받았음 확인' : photo.requestedBy.includes(member) ? '다운로드 요청됨' : '아직 요청하지 않음'}><Icon name={photo.receivedBy.includes(member) ? 'check' : photo.requestedBy.includes(member) ? 'download' : 'image'} size={16} /></span></div><button className="icon-button" aria-label={`${photo.name} 다운로드 선택 해제`} disabled={busy} onClick={() => setDownloadIds(current => current?.filter(id => representativeDownloadIds([id], stacks)[0] !== photo.id) ?? null)}><Icon name="close" /></button><div className="receipt-actions">{photo.requestedBy.includes(member) && <><button className="icon-button" disabled={busy} aria-label="받았음 확인" aria-pressed={photo.receivedBy.includes(member)} onClick={() => void mutate(() => downloadState([photo.id], photo.receivedBy.includes(member) ? 'reset' : 'received'))}><Icon name="check" /><span className="receipt-label">{photo.receivedBy.includes(member) ? '받았음' : '수령 확인'}</span></button><button className="icon-button" disabled={busy} aria-label="기록 되돌리기" onClick={() => void mutate(() => downloadState([photo.id], 'reset'))}><Icon name="retry" /></button></>}</div><button className="icon-button outlined" disabled={busy || !downloadReady} aria-label={`${photo.name} 원본 다운로드`} onClick={() => void download(photo)}><Icon name="download" /></button></div>)}</div></Modal>}
    {memberRemoval && <Modal label="멤버 변경 확인" onClose={() => { if (!busy) setMemberRemoval(null); }} className="download-dialog"><header className="dialog-header"><h2>{memberRemoval.name}</h2><button className="icon-button" aria-label="멤버 변경 취소" disabled={busy} onClick={() => setMemberRemoval(null)}><Icon name="close" /></button></header>{errorControl()}<button className="button primary" disabled={busy} onClick={() => void removeMember()}>{memberRemoval.id === remote?.userId ? '나가기' : '내보내기'}</button></Modal>}
    {managerOpen && !memberRemoval && <Modal label="공유보관함 관리" onClose={dismissManager} className="download-dialog shared-dialog"><header className="dialog-header"><div><h2>{incomingInvite ? '공유보관함 초대' : !remote ? '로그인' : { create: '새 보관함', join: '초대 참여', invite: '친구 초대', settings: '보관함 설정', account: '계정' }[managerView]}</h2>{!incomingInvite && remote?.album && ['invite', 'settings'].includes(managerView) && <strong className="dialog-context">{remote.album.title}</strong>}</div><button className="icon-button" disabled={busy} aria-label="공유보관함 관리 닫기" onClick={dismissManager}><Icon name="close" /></button></header>
      {!remote ? <div className="connect-actions">
        {errorControl()}
        {approvalCode !== null ? <section className="approval-pending" aria-label="계정 승인 대기">
          <Icon name="clock" size={28} /><h3>관리자 승인 대기 중</h3>
          {approvalCode && <><span>계정 코드</span><output aria-label="계정 코드">{approvalCode}</output></>}
          <button className="button primary" disabled={busy || loading} onClick={() => void connectShared()}><Icon name="retry" />승인 상태 확인</button>
          <button className="text-button" disabled={busy || !passkeySupported() || passkeyRegistered}
            onClick={() => void mutate(async () => { await registerPasskey(); setRegisteredFor(server.userId ?? null); return []; }, '패스키 등록 완료')}>
            {passkeyRegistered ? '패스키 등록 완료' : '패스키 등록'}
          </button>
        </section> : incomingInvite && <strong>로그인하면 초대받은 보관함에 참여해요.</strong>}
        {approvalCode !== null && <strong>다른 계정으로 로그인</strong>}
        {loginActions()}
        {!incomingInvite && <button className="text-button" disabled={busy} onClick={() => void returnLocal()}>기기 보관함</button>}
      </div> : incomingInvite ? <section aria-label="초대 참여" aria-busy={busy}>
        {inviteFailure ? <form className="shared-form" onSubmit={event => { event.preventDefault(); void joinSharedAlbum(); }}>
          <span role="img" aria-label={inviteFailure === 'invalid' ? '사용할 수 없는 초대' : inviteFailure === 'full' ? '보관함 인원 제한' : '초대 참여 실패'}><Icon name={inviteFailure === 'invalid' ? 'close' : inviteFailure === 'full' ? 'user' : 'alert'} size={40} /></span>
          <strong role="alert">{visibleError(error)}</strong>
          <label htmlFor="incoming-token">{inviteFailure === 'invalid' ? '새 초대 링크' : '초대 링크'}</label><input id="incoming-token" aria-label="초대 링크" value={inviteToken} maxLength={2048} required disabled={busy} onChange={event => setInviteToken(event.target.value)} />
          <button className="button primary" disabled={busy || !inviteToken.trim()}>{inviteFailure === 'invalid' ? '참여' : '재시도'}</button>
        </form> : <div className="empty-state" role="status" aria-label="보관함 참여 중"><span className="loading-dot" /></div>}
      </section> : <>
        {errorControl()}
        {managerView === 'create' && <form className="shared-form focused-form" onSubmit={event => { event.preventDefault(); void createSharedAlbum(); }}><aside className="retention-policy"><strong>생성일부터 7일간 보관</strong>보관함 주인은 한 번만 7일 무료 연장할 수 있어요. 만료되면 보관함과 사진·동영상이 자동 삭제돼요.</aside><label htmlFor="album-name">보관함 이름</label><input id="album-name" aria-label="보관함 이름" value={albumTitle} maxLength={80} required onChange={event => setAlbumTitle(event.target.value)} disabled={busy} /><label htmlFor="owner-nickname">닉네임</label><input id="owner-nickname" aria-label="닉네임" value={ownerNickname} maxLength={24} required autoComplete="nickname" onChange={event => setOwnerNickname(event.target.value)} disabled={busy} /><button className="button primary" disabled={busy || !albumTitle.trim() || !ownerNickname.trim()}>만들기</button></form>}
        {managerView === 'join' && <form className="shared-form focused-form" onSubmit={event => { event.preventDefault(); void joinSharedAlbum(); }}><label htmlFor="invite-token">초대 코드</label><input id="invite-token" aria-label="초대 코드" value={inviteToken} onChange={event => setInviteToken(event.target.value)} maxLength={2048} required disabled={busy} aria-invalid={!!error && !!inviteToken} /><button className="button primary" disabled={busy || !inviteToken.trim()}>참여</button></form>}
        {managerView === 'invite' && inviteLink && <section className="invite-panel" aria-label="친구 초대"><label htmlFor="share-link">초대 링크</label><input id="share-link" aria-label="초대 링크" value={inviteLink} readOnly onFocus={event => event.target.select()} /><div className="invite-actions">{typeof navigator.share === 'function' && <button className="button primary" disabled={busy} onClick={() => void shareInvite()}><Icon name="share" />공유하기</button>}<button className={`button ${typeof navigator.share === 'function' ? 'secondary' : 'primary'}`} aria-label="초대 링크 복사" disabled={busy} onClick={async () => { try { await navigator.clipboard.writeText(inviteLink); setCopied(true); } catch { setCopied(false); document.getElementById('share-link')?.focus(); } }}><Icon name={copied ? 'check' : 'copy'} />링크 복사</button></div><dl className="invite-expiry"><dt>만료</dt><dd><time dateTime={new Date(inviteExpires).toISOString()}>{new Date(inviteExpires).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time></dd></dl><button className="text-button invite-renew" disabled={busy} onClick={() => void invite(true)}><Icon name="retry" size={17} />링크 재발급</button></section>}
        {managerView === 'settings' && remote.album && <section className="member-settings" aria-label="보관함 설정"><h3>멤버 <span>{remote.members.length}</span></h3>{remote.album.ownerId !== remote.userId && <button className="button secondary" disabled={busy} onClick={() => setMemberRemoval({ id: remote.userId, name: remote.album!.title })}>보관함 나가기</button>}<ul className="settings-member-list">{remote.members.map(value => <li key={value.id}><span className="avatar" aria-hidden="true" style={{ background: value.color }}>{value.name.slice(0, 1)}</span><span>{value.name}</span>{value.id === remote.album!.ownerId && <span role="img" aria-label="보관함 주인"><Icon name="star" size={16} /></span>}{remote.album!.ownerId === remote.userId && value.id !== remote.userId && <button className="icon-button" aria-label={`${value.name} 내보내기`} disabled={busy} onClick={() => setMemberRemoval({ id: value.id, name: value.name })}><Icon name="minus" /></button>}</li>)}</ul><form className="member-name-form" onSubmit={event => { event.preventDefault(); void saveNickname(); }}><label htmlFor="own-nickname">내 닉네임<input id="own-nickname" aria-label="내 닉네임" value={nickname} maxLength={24} required disabled={busy} onChange={event => setNickname(event.target.value)} /></label><button className="button secondary" disabled={busy || !nickname.trim()}>저장</button></form></section>}
        {managerView === 'account' && <div className="account-actions"><div className="account-identity"><span>계정</span><code>{remote.userId}</code></div>{GOOGLE_LOGIN_ENABLED && <button className="button secondary" disabled={busy} onClick={() => void switchGoogleAccount()}>Google 계정 전환</button>}<button className="button secondary" disabled={busy} onClick={signOut}>로그아웃</button>{googleButton(true)}<button className="button secondary" disabled={busy || !passkeySupported()} onClick={() => void mutate(async () => { await registerPasskey(); setRegisteredFor(server.userId ?? null); return photos; }, '패스키 등록 완료')}>{passkeyRegistered ? <Icon name="check" /> : <Icon name="lock" />}패스키 등록</button><button className="button secondary" disabled={busy} onClick={() => void returnLocal()}><Icon name="image" />기기 보관함</button></div>}
      </>}
    </Modal>}
  </div></ApprovalContext.Provider>;
}

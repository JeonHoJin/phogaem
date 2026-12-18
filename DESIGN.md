# Design

## Source of truth
Status: Active. Date: 2026-12-17. Surface: Phogaem shared travel library, photo collection/download and large-screen viewing.

This file defines the experience implemented in the current working version; publishing follows the verified Pages workflow. Evidence reviewed: README.md, docs/plan.md, docs/approval.md, apps/web/src/App.tsx, existing styles and browser scenarios; entry and recovery now use brief Korean context where the next action would otherwise be unclear. Legacy migration inputs included local-first entry, explanatory paragraphs and a combined shared-library manager. The current action surfaces are separated by purpose; synthetic before/after evidence is retained under .local/ui-toolbar/. Existing synthetic screenshot baselines are implementation references, not an approved target mockup.

The user journey is specified in [docs/user-flow.md](docs/user-flow.md). This file owns design rules; technical/security contracts remain in docs/architecture.md and docs/approval.md.

## Brand
포갬 / Phogaem. Calm, personal, quietly playful. Preserve the layered photo mark and warm greens. Photos and direct interaction carry the experience. No visible slogans, promotional eyebrows, feature introductions, reassuring paragraphs or technical explanations. Avoid gradients, glossy dashboard cards and fabricated travel photographs.

## Product goals
Collect travel originals, merge byte-identical duplicates, select wanted photos and download them; enjoy photos together on a large screen. Success means participants can complete these jobs without reading instructions.

Private R2 storage and supervised thumbnail/Gemma processing are implemented. Manual comparison candidates use the existing analysis descriptors; they are not a production verdict that images are identical. No automatic merge/delete, best-shot verdict, deletion/retention UI, automatic photo upload or native TV app is introduced. Shared-account approval and album membership remain mandatory.

## Personas and jobs
About four travel friends: a phone user contributing photos, a returning participant collecting friends' originals, and a group viewing on a connected TV. Participants navigate real shared libraries under their own accounts. Simulated member switching and browser-only samples are development/secondary surfaces, not the normal entry experience.

## Information architecture

Invitation links use a dedicated join surface, never the create-library form. An existing approved account joins and opens the invited album directly; a new browser still requires explicit sign-in/start and account approval, then continues to the same album automatically. Pending access retains the link. Expired/replaced/full/unavailable invitations offer named states with icons and retry or replacement-link input. Opening an invitation in an already-running app is handled; closing it cancels automatic participation. Successful entry resets previous photo filters.
- `/phogaem/` enters sign-in or the participant's library list. Existing identity may resume its session; first visit alone must not create an identity or open a passkey prompt.
- An invitation opens its travel context and preserves that destination through sign-in and approval. Album access begins only after approval, membership checks and explicit participation.
- Library list: trip cover/name, participant avatars, photo count and create action. New album names default to the browser-local date as `yymmdd 여행`; preserve edited drafts. New users see the create action without an introductory paragraph.
- Album: trip name, participants, upload, filters and photo grid. Selection reveals a compact download tray. Viewing and selection are distinct interactions.
- Comparison: an explicit `비교` action loads candidate groups for the current shared album. Groups intersect the active photo filters and need at least two visible members. A comparison modal presents at most four thumbnails at a time; originals load only on explicit expansion, with paging, shared selection, larger viewing and the existing download flow. No confidence percentages or explanatory copy.
- Viewer: contain-fit photo, previous/next, slideshow, fullscreen and close. Controls can recede during viewing and remain keyboard/touch accessible.
- Show the seven-day policy and automatic deletion before creating a shared album. Timed albums show days left and a local expiration date and time. Only the owner sees `7일 무료 연장` until used. Hide these controls and dates for legacy and device-only albums.
- Album navigation uses a visible `보관함 목록` action and the native album selector. `친구 초대` and `보관함 설정` are bordered, labeled controls of at least 44px, separated from photo comparison/refresh/notifications in the photo tools row.
- `새 보관함`, `초대 참여`, `친구 초대`, `보관함 설정` and `계정` each open one focused surface. Invite shows only its library context, link, sharing/copy actions and expiry. Settings shows current members and the caller’s nickname; account contains authentication and local-library actions. Reopening a still-valid locally available invite must not silently replace its token. Provide an explicit owner-only `링크 재발급` action for invalidated or deliberately replaced links.
- Invitation/account actions are secondary controls. No shared-connection management step, storage-mode chooser or technical account explanation in the main journey.
- Local library and synthetic samples remain explicitly separate secondary/development entry points; never present local uploads as shared. Moving existing local photos to a shared album requires a deliberate action.

## Design principles
1. Allow a short purpose line at entry, local-storage scope, sign-in and approval context, actionable errors, and the next step for mobile transfers. Keep the photo workspace free of onboarding text.
2. Allow essential identity/action data: trip and participant names, filenames, concise button/filter/field names, dates, counts, bytes and numeric progress. Do not disguise explanations as headings, button labels, tooltips, placeholders or short status badges.
3. Express state through placement, stable visual state, progress, icon/shape and available actions. Never depend on color or animation alone. Visible labels name actions or entities, not sentences about what is happening.
4. Images first. Clicking a photo opens it; a separate selection control/mode selects it. Multi-select exposes the next action beside its count.
5. Preserve originals. Merge byte-identical originals while retaining contributors. Similar photos must not be silently merged or deleted.
6. A download request is not a confirmed receipt. Keep distinct visual states and a deliberate receipt toggle/reset; never infer file-system completion from a browser download event.
7. Recovery must be actionable at the affected item or region. Do not replace guidance paragraphs with unexplained dead ends, disabled controls or endless spinners.

## Visual language
Reuse tokens in apps/web/src/styles.css: warm off-white canvas, white surfaces, ink #263128, olive #485e35 and pale sage accents; system Korean sans-serif, 4/8px spacing, 12–20px radii, restrained borders and minimal shadows. Remove decorative English eyebrows and marketing headings from product screens.

Use consistent local SVG icons for upload, download, selection, receipt, retry, lock, connectivity, copy, fullscreen and playback. Each state must have a shape/icon and stable layout representation; motion supplements it. Numeric upload progress may use `12/48` and a progress track. Photos and explicit synthetic sample thumbnails supply imagery. No remote fonts, images or analytics.

## Components

Similar photos collapse into a single photo stack in the normal album grid. The shared representative appears in front, with offset cards and a numeric count behind it. Clicking the stack opens its authorized members, including members excluded by individual-photo filters; filters decide whether the representative card appears. A star control changes the shared representative. Gallery selection and every new download use one representative per stack, plus ungrouped singles. Originals remain available for explicit viewing. Do not imply the initial deterministic representative is an AI quality winner.

A member without a nickname receives a focused nickname form on entry. Names are local to a library, 1–24 characters, and are stored on the server. Invited members set their own names on entry; owners supply their nickname together with the album title in the create form, saved atomically with creation. Legacy members are prompted at next entry. Names appear on uploads and member avatars; no instructional paragraphs are added.
Use existing SVG icon style for a person-plus invitation, gear settings and layered-library navigation. Native share sheets are opened only by an explicit `공유하기` action; retain link copy when unavailable. Do not add guide text, tooltips or confirmation paragraphs.
Reuse BrandMark, native controls, filter chips, photo cards, photo grid, selection tray and fullscreen viewer. Evolve the shared manager into library-list, sign-in, invitation and account surfaces. Add item-level upload progress/retry states, a lock/pending access surface and a receipt toggle with distinct requested/confirmed appearances.

Add candidate group cards and a comparison modal using existing Preview, Modal and selection controls. Candidate loading/error/empty states use icons, numeric counts and explicit refresh/retry. Stale requests cannot restore data after source/album changes or approval denial.

Remove sentence-based empty-state headings, helper paragraphs, banners, success/error toasts, hover tooltips, dialog footnotes and preview explanations. Dialogs remain only where an actual choice/input is needed. Field labels and concise action names may remain; placeholder instructions do not. Shared tokens stay in styles.css; no parallel design system.

## Accessibility
Target WCAG 2.2 AA. Keep nonvisual accessible names, state descriptions, error associations and live announcements for assistive technology; visible errors use the same safe message as assistive technology. Do not remove semantics to hide text.

Use native controls, visible focus, aria-pressed/selected states and meaningful image alternatives. Icon-only controls have accessible names but no explanatory browser `title` tooltip. Modals restore focus; Escape closes; arrows navigate photos; slideshow is pauseable and respects reduced motion. Touch targets are at least 44px. State is distinguishable without color, motion or hover. Provide equivalent recovery for screen readers.

## Responsive behavior

The album grid supports a selection mode with horizontal sweep initiation, inclusive row-to-row range selection, reverse-range restoration and deselection starting from an already selected item. Ordinary one-finger vertical movement scrolls; normal photo taps open the photo outside selection mode. Selection controls remain keyboard-accessible. Two-finger pinch-out enlarges photos (fewer columns), pinch-in reduces photos (more columns); explicit zoom controls provide the same action. Columns are bounded to 2–6 on phones and 2–8 on larger screens, remembered per app/browser, and changing density preserves selected representative IDs. No global browser zoom prohibition is added. Gesture cancellation, source changes, disabled controls and pinch transition stop selection/autoscroll safely. No guidance copy is added.
390px mobile prioritizes photo picking/upload, a two-column grid, compact filter controls and a safe-area-aware selection tray. Tablet uses three columns; desktop uses four with a 1440px content maximum. Desktop supports drag/drop and keyboard selection/viewing. TV via a connected browser emphasizes a dark contain-fit viewer and minimal playback controls. No essential action depends on hover. Longer filenames/trip names must not cause overflow.

## Interaction states
Use compact state labels, concrete values and a short recovery message when needed.

| Situation | Visible response and recovery |
| --- | --- |
| Loading | Region skeleton/progress; retain stable layout and already-loaded photos. |
| Empty library list / album | Create / upload control in the content region; no empty-state sentence. |
| No filter matches | Keep active filters visible with a reset action in the empty grid. |
| Upload in progress | Per-file thumbnail/progress and aggregate numeric count; prevent conflicting actions. |
| Upload rejected / interrupted | Mark the affected item with a distinct failure icon and retry/remove/reselect actions; retain successful items and pending selection. File selection constrains supported formats. |
| File/storage capacity limit | Preserve queued items, identify affected items, expose remove/reselect and capacity values where known. Do not offer an unchanged retry for a deterministic rejection. |
| Slow/offline | Static connectivity state plus retry on affected region; preserve entered data. Do not silently start new uploads on reconnection. |
| Approval pending | Lock/pending appearance, account code, recheck and account-switch actions. Keep invited trip context; no automatic admission. |
| Approval revoked | Clear protected photo/viewer/selection state on denial; return to the locked surface. |
| Invalid/expired invitation | Unavailable invitation state with exit and replace-link controls; do not join automatically or bypass approval. |
| Failed album transition | Keep prior album and photos together; retry at the target selection. |
| Preview unavailable | Photo/file placeholder with download action; retry only for a retriable fetch failure. |
| Download | Original download action, separate requested/receipt icons and explicit receipt toggle/reset. Cancellation or failure never sets confirmed receipt. |
| Operation completed | Updated grid, progress or icon state is the feedback; no toast or success sentence. |

Authentication may invoke browser/OS-owned passkey or file/download dialogs. Their text is outside the app's rendering control. Do not add application-owned explanatory copy around them; do not claim platform dialogs contain no text.

## Content voice
Visible product language consists of identifiers, compact action/filter/field names and concrete values. Examples: `올리기`, `선택`, `다운로드`, `재시도`, `참여`, `내 사진 제외`, `받은 사진 제외`, `12/48`, `64 MB`. Use a specific status such as `관리자 승인 대기 중` with an adjacent action.

Keep status copy short. Never echo raw exceptions, filenames or server diagnostics in error messages. Help/tooltips must not become a hidden alternative guidance flow. Technical documentation and nonvisual accessibility descriptions can explain behavior. Name the actual state honestly: no UI may represent a requested download as saved, or a local-only photo as shared.

## Implementation constraints
React + TypeScript + Vite at `/phogaem/`; native IndexedDB/Web Crypto and approved mlhops operations. No new dependencies or actual R2 requests are required by this design. Keep CSP, transport/session protections and approval/membership checks. Never weaken authentication to shorten a journey.

Shared originals are lazy, paced and released offscreen. Shared limit remains 16MiB/photo; secondary local mode 50MiB. Preserve HEIC originals even when preview fails. Selected originals download with one action: a single original stays a direct file, multiple originals use a dependency-free stored ZIP32 with UTF-8 safe filenames and CRC32. Archives are capped at 256MiB of originals; the download dialog shows size/capacity and lets users remove entries. Receipt confirmation remains separate.

Acceptance for the UI migration: traverse normal, empty, loading, failed, offline, pending/revoked approval, expired invitation, unsupported preview and partial-upload/download flows with concise entry and recovery messages; verify useful recovery and no false success. Check semantic accessibility and 390px/1920px layouts. Test state, action and result while retaining security and byte-preservation coverage. No automatic approval, production test identities or real user-photo fixtures.

## Open questions
- [x] Product/implementation: each member sets an album-local nickname on entry, using a field and completion action without instructional onboarding.
- [ ] Implementation: validate batch delivery on physical mobile browsers; ZIP byte preservation and separate receipt states are covered by automated browser tests.
- [ ] Implementation: validate whether icon/shape/action vocabulary makes pending access, deterministic rejection and unavailable previews understandable on mobile; improve the structure if testing exposes ambiguity.
- [ ] Product: retention duration remains a separate decision, with no new cloud cost introduced by this UI contract.

The shared `중복` filter includes repeated identical-file imports and known members of similar-photo candidate groups. It fetches candidates without opening comparison, refreshes on analysis state changes, and retains AND semantics for the other active filters. Similarity never changes original bytes, exact deduplication, or receipt state.

Photo selection commits compact preparation feedback before enumerating or validating the batch. Upload progress stays fixed within the viewport through the final album refresh, using only a spinner, progress bar and numeric completed/total count. Preparation and a pending first response use indeterminate progress. Large batches yield between groups of files and show at most 32 waiting rows during transfer, plus the remaining count; failed queues expose every remaining file for recovery. Approval revocation clears queued filenames and progress together with protected album content.

Grid density uses one selection circle inside the same 44px touch target at every column count. Ready thumbnails preload and retain object URLs within 1,200px above/below the viewport. A memory-only LRU retains up to 128 thumbnail blobs or 24MiB, whichever limit comes first, so returning to a recently viewed row avoids another request. Originals keep the narrow lazy-load behavior and are never cached here. Source/account transitions and approval revocation clear the cache; late requests cannot refill a cleared generation. At dequeue, explicit original reads precede thumbnails and currently visible thumbnails precede farther previews, preserving the existing concurrency and request pacing.

Before opening the native file chooser, commit a compact spinner without a fake file count. Keep it visible through focus/visibility changes while iOS may still be preparing assets; only a file change, native cancel, explicit cancel or source reset ends it. Late file deliveries retain their original album/source identity and cannot upload into another album. The web app cannot control preparation/transcoding before the browser delivers files.

Shared MP4/MOV/WebM videos are accepted up to 20MiB (existing gateway ceiling), while photos retain 16MiB. Each video is an independent item even when bytes match; videos never enter duplicate groups or image/Gemma processing. Grid video cards use a play icon without fetching the original. Opening one fetches its protected original for a controls-enabled inline video player; codec failures retain the original download action. Slideshows skip videos. Original downloads and ZIP bytes remain unchanged.

The native chooser advertises `image/*,video/*`, rather than enumerating specific MIME types. WebKit's original-representation path recognizes the generic image UTI; enumerated formats can select the compatible/transcoding path even when HEIC is listed. This is a best-effort picker hint, not a guarantee that Safari dismisses immediately: the browser controls asset preparation and may delay dismissal before delivering any web event. Exact extension/MIME allowlists, byte signatures and size limits remain enforced in the application and backend. Actual iPhone dismissal timing requires device validation; browser change-event tests do not measure it. References: https://bugs.webkit.org/show_bug.cgi?id=325067 and https://github.com/WebKit/WebKit/blob/main/Source/WebKit/UIProcess/ios/forms/WKFileUploadPanel.mm .

Each photo in a similarity comparison offers a compact `분리` action (`중복에서 빼기` for assistive technology). It separates that photo from the current group without deleting or changing any original. The album shares persistent pair exclusions against the other current members; later analysis cannot join a rejected pair through another photo. The photo remains eligible for genuinely different future groups. Use the server's refreshed groups and cover choices immediately for the grid, duplicate filter, selection and download normalization. A failed write stays inside comparison with icon/retry controls; revoked approval clears protected content. Exact-byte repeat imports remain a single canonical original and are not split by this action.

The library is a continuous square-tile media grid: zero row/column gaps, no card padding or rounded frame borders, and no painted filename/size/contributor captions. Mobile tiles extend to the viewport edges; surrounding toolbar spacing remains. Captions and identifiers remain available to assistive technology and downloads. Stack peeks stay inside each cell. Selection rings, duplicate counts and a small video marker overlay the tile. Processing activity is a compact overlay; a single 44px failure control opens per-job retry actions without creating caption rows or overlapping multiple 44px buttons in dense cells.

Remote video cards use the private cached WebP first-frame thumbnail when ready. Video processing exposes only `thumbnail`; it never reports fake vision completion or enters Gemma/duplicate analysis. Pending/failed/legacy-unprocessed video tiles do not automatically download video originals. Native video playback loads the original only when explicitly opened. Existing videos enter a bounded quota-aware thumbnail backfill; originals remain untouched.

Trash is a separate, exclusive library filter. Moving an explicitly selected photo/video soft-deletes that canonical item for the whole album; it does not implicitly move every similar stack member. The uploader/contributor or album owner can move/restore; other members can inspect trash. Normal lists, filters, comparisons, representatives, downloads and pending analysis exclude trash. The bin shows individual items, supports explicit preview and restore, and disables uploads, comparison, processing retry and app download actions. No purge or retention timer is introduced. Originals, thumbnails, contribution/receipt metadata and storage reservations remain retained. Re-uploading the same canonical image returns a conflict until explicitly restored.

Active and trash views load disjoint server partitions. Changing partition is a source transition that invalidates late picker events, candidate responses, metadata polls and preview caches. A committed trash/restore write removes affected IDs from the current partition immediately; failures leave the original selection intact. No explanatory copy or confirmation prose is added: use `휴지통`, `복원`, icons and concrete counts.

Bulk uploads retain a fixed numeric completed/total and committed-byte summary, including a dismissible completion state. Pause stops scheduling new transfers; started writes drain before resuming becomes available, and only uncommitted files resume. No automatic retry or background persistence is promised. The queue starts collapsed and uses a scrollable 32-file page in every state; page controls and file removal remain available on failure. Removing a file updates the batch totals. Clear/remove pending files before starting a different selection; a new selection never silently replaces a pending batch; album/account transitions and approval revocation clear queue details and summaries. Full-size files are never decoded just to render the queue.

Authentication controls name their actual method: Google로 로그인, 패스키로 로그인, 기기 계정으로 계속. Google has a full visible label and the primary position; device-local entry remains secondary. Preserve existing approval and explicit identity creation boundaries.

Download remains available when similarity lookup is unavailable. Recheck the active album before retrieval; only network/5xx similarity failures permit exact selected active originals as fallback. Authorization, missing-resource and conflict failures remain blocking. Successful similarity responses retain representative-only resolution.

Large downloads automatically partition selected representatives in stable order into at most 256MiB per part. Each part has an explicit download action, fraction, item count and byte size. One click retrieves one part; do not silently trigger multiple browser downloads. Requested parts expose a retry icon, never a received checkmark. Preserve existing per-photo receipt confirmation. Partial/failed parts remain retryable and fresh active membership/representative checks apply to each request.

During an active upload, browsing the same active library remains available: ordinary filters, selection, density and full-screen viewing. Source changes, trash and server mutations remain blocked until the transfer drains. Uploading does not grant access to another account/library. Failed files expose count, per-file size/limit where applicable and a bulk exclusion action.

Account settings show the actual account identifier, Google account switching and explicit logout. Logout clears protected UI/cache and suspends implicit device-key authentication across tabs/reloads; explicit same-device login can reuse the retained non-exportable key. This is a local browser logout, not revocation of every device's server tokens. No fabricated account email is displayed.

The owner can remove other members; members can leave. Confirm via target name plus the action, without explanatory copy. Owners cannot remove themselves. Successful removal immediately clears departed state even if the following metadata refresh fails. Existing invitation tokens are invalidated, while existing originals/contributions remain; a new invite can permit rejoining.

Shared upload recovery persists only account/library-scoped completion fingerprints and occurrence counts, never original files or filenames. On reopening a library, an interrupted batch offers numeric progress and explicit re-selection. Reselected files are hashed sequentially and matched against acknowledged occurrences still present in the active library before skipping; identical video multiplicity is preserved. File selection is required again after reload. No claim of background upload or automatic photo-library access is made.


## Mobile transfers

The fixed upload panel shows the phase, remaining count and acknowledged bytes. During recovery the progress bar tracks file checks, then returns to completed transfers. Make pause, resume and review visible by name. Review opens the first affected queue page.

The download dialog offers original files through the native share sheet when supported. Prepare just the selected group (up to 10 files and 50MiB). The user opens the sheet with a second tap so the call retains [transient activation](https://webkit.org/blog/13862/the-user-activation-api/). Test the actual files with [canShare](https://www.w3.org/TR/web-share/#canshare-method). Keep individual and ZIP downloads available. A successful handoff only records a request. Require an explicit receipt after the user checks the destination. Never retain prepared files across selection changes, dialog closure or logout.

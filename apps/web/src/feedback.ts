// Error messages can include filenames, server diagnostics or browser exception text.
// Only display fixed copy, including when an upload has partially succeeded.
const feedback: readonly [RegExp, string][] = [
  [/파일당 최대 16MB/, '공유 사진은 한 장에 16MB까지 올릴 수 있어요.'],
  [/파일당 최대 20MB/, '동영상은 한 개에 20MB까지 올릴 수 있어요.'],
  [/파일당 최대 50MB/, '기기 보관함에는 파일당 50MB까지 올릴 수 있어요.'],
  [/비어 있는 파일/, '빈 파일을 제외하고 다시 올려 주세요.'],
  [/SVG 파일|지원하는 사진 또는 동영상|photo content does not match/, '지원하지 않는 파일을 제외하고 다시 올려 주세요.'],
  [/사진 파일 이름/, '파일 이름을 바꾼 뒤 다시 올려 주세요.'],
  [/보관 기간 종료|album expired/, '보관 기간이 끝났어요.'],
  [/album storage limit reached/, '보관함의 파일 수나 용량이 한도에 도달했어요.'],
  [/storage capacity reached/, '공유 저장 공간이 가득 찼어요. 관리자에게 문의해 주세요.'],
  [/album limit reached/, '만들 수 있는 보관함 수를 초과했어요.'],
  [/matching photo is in trash/, '같은 사진이 휴지통에 있어요. 휴지통에서 복원해 주세요.'],
  [/QuotaExceededError|exceeded the quota|storage quota/i, '기기 저장 공간을 확보한 뒤 다시 시도해 주세요.'],
  [/사이트 저장소|저장 공간과 브라우저|IndexedDB|localStorage|sessionStorage/i, '브라우저에서 사이트 데이터 저장을 허용해 주세요.'],
  [/패스키 확인이 취소/, '패스키 확인을 취소했어요.'],
  [/패스키를 쓸 수 없어요/, '패스키를 사용하려면 Safari나 Chrome에서 열어 주세요.'],
  [/패스키가 이미/, '이 기기의 패스키가 이미 등록돼 있어요.'],
  [/현재 계정의 패스키/, '현재 계정에 등록한 패스키를 선택해 주세요.'],
  [/Google 로그인|Google 인증/, 'Google 로그인을 완료하지 못했어요. 다시 시도해 주세요.'],
  [/로그인 확인|로그인이 필요|로그인 상태|로그인 응답|로그인 수단|^HTTP 401$/, '다시 로그인해 주세요.'],
  [/이 작업을 할 권한/, '이 작업을 할 권한이 없어요.'],
  [/초대 없음/, '만료되었거나 유효하지 않은 초대예요. 새 초대 링크를 받아 주세요.'],
  [/초대 참여 실패/, '초대에 참여하지 못했어요. 잠시 후 다시 시도해 주세요.'],
  [/member limit reached/, '보관함 참여 인원이 가득 찼어요.'],
  [/초대가 만료|초대 코드 오류|초대 링크를 확인/, '새 초대 링크를 받아 다시 참여해 주세요.'],
  [/초대 공유 실패/, '초대 링크를 복사해 공유해 주세요.'],
  [/닉네임 확인 필요/, '닉네임을 1~24자로 입력해 주세요.'],
  [/요청이 잠시 몰렸어요|^HTTP 429$/, '요청이 많아요. 잠시 후 다시 시도해 주세요.'],
  [/공유 서버가 아직|storage accounting unavailable/, '잠시 후 다시 연결해 주세요.'],
  [/서버에 연결하지|연결 실패|Failed to fetch|NetworkError|Load failed/i, '네트워크 연결을 확인하고 다시 시도해 주세요.'],
  [/보관함이나 사진을 찾을|사진의 보관함을 찾지/, '보관함이나 사진을 찾을 수 없어요.'],
  [/사진 묶음 변경|사진 목록 변경|보관함 변경/, '보관함이 변경됐어요. 사진을 다시 선택해 주세요.'],
  [/다운로드할 사진 없음|사진 선택을 확인/, '사진을 다시 선택해 주세요.'],
  [/처리 후 중단됐어요/, '업로드가 중단됐어요. 남은 파일을 확인해 주세요.'],
];

export function visibleError(message: string): string {
  if (!message) return '';
  return feedback.find(([pattern]) => pattern.test(message))?.[1] ?? '작업을 완료하지 못했어요. 다시 시도해 주세요.';
}

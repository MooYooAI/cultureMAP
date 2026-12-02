// 화면 문구 번역(한국어 → 영어·중국어(간체)·일본어). 페이지는 한국어로 만들고(검색 노출용),
// 방문자가 오른쪽 위에서 언어를 고르면 브라우저가 화면 글자를 이 사전으로 바꿔 보여 준다.
// 행사 이름·장소·소개처럼 데이터에서 오는 글은 바꾸지 않는다(대신 구글 번역 링크를 단다).
// 브라우저(assets/lang.js)와 테스트(Node)가 함께 쓰는 순수 함수만 둔다.

export const LANGS = [
  { code: 'ko', label: '한국어', html: 'ko', google: '' },
  { code: 'en', label: 'English', html: 'en', google: 'en' },
  { code: 'zh', label: '中文', html: 'zh-Hans', google: 'zh-CN' },
  { code: 'ja', label: '日本語', html: 'ja', google: 'ja' },
];
export const LANG_CODES = LANGS.map((l) => l.code);
const IDX = { en: 0, zh: 1, ja: 2 };

// 시·도 이름(목록 칸·제목·날씨에 쓰이는 짧은 이름, 검색용 이름, 정식 이름 모두).
const PLACES = {
  전국: ['Korea', '全国', '全国'],
  서울: ['Seoul', '首尔', 'ソウル'],
  서울특별시: ['Seoul', '首尔特别市', 'ソウル特別市'],
  부산: ['Busan', '釜山', '釜山'],
  부산광역시: ['Busan', '釜山广域市', '釜山広域市'],
  대구: ['Daegu', '大邱', '大邱'],
  대구광역시: ['Daegu', '大邱广域市', '大邱広域市'],
  인천: ['Incheon', '仁川', '仁川'],
  인천광역시: ['Incheon', '仁川广域市', '仁川広域市'],
  광주: ['Gwangju', '光州', '光州'],
  광주광역시: ['Gwangju', '光州广域市', '光州広域市'],
  대전: ['Daejeon', '大田', '大田'],
  대전광역시: ['Daejeon', '大田广域市', '大田広域市'],
  울산: ['Ulsan', '蔚山', '蔚山'],
  울산광역시: ['Ulsan', '蔚山广域市', '蔚山広域市'],
  세종: ['Sejong', '世宗', '世宗'],
  세종특별자치시: ['Sejong', '世宗特别自治市', '世宗特別自治市'],
  경기: ['Gyeonggi', '京畿', '京畿'],
  경기도: ['Gyeonggi-do', '京畿道', '京畿道'],
  강원: ['Gangwon', '江原', '江原'],
  강원도: ['Gangwon-do', '江原道', '江原道'],
  강원특별자치도: ['Gangwon-do', '江原特别自治道', '江原特別自治道'],
  충북: ['Chungbuk', '忠北', '忠北'],
  충청북도: ['Chungcheongbuk-do', '忠清北道', '忠清北道'],
  충남: ['Chungnam', '忠南', '忠南'],
  충청남도: ['Chungcheongnam-do', '忠清南道', '忠清南道'],
  전북: ['Jeonbuk', '全北', '全北'],
  전북특별자치도: ['Jeonbuk-do', '全北特别自治道', '全北特別自治道'],
  전남: ['Jeonnam', '全南', '全南'],
  전라남도: ['Jeollanam-do', '全罗南道', '全羅南道'],
  경북: ['Gyeongbuk', '庆北', '慶北'],
  경상북도: ['Gyeongsangbuk-do', '庆尚北道', '慶尚北道'],
  경남: ['Gyeongnam', '庆南', '慶南'],
  경상남도: ['Gyeongsangnam-do', '庆尚南道', '慶尚南道'],
  제주: ['Jeju', '济州', '済州'],
  제주도: ['Jeju-do', '济州岛', '済州島'],
  제주특별자치도: ['Jeju-do', '济州特别自治道', '済州特別自治道'],
};

// 종류(배지·고르는 칸은 단수, 제목은 복수).
const KINDS = {
  축제: ['Festival', '庆典', 'お祭り'],
  공연: ['Performance', '演出', '公演'],
  전시: ['Exhibition', '展览', '展示'],
  '행사·체험': ['Activities', '活动·体验', 'イベント・体験'],
};
const KINDS_PLURAL = {
  축제: ['Festivals', '庆典', 'お祭り'],
  공연: ['Performances', '演出', '公演'],
  전시: ['Exhibitions', '展览', '展示'],
  '행사·체험': ['Activities', '活动·体验', 'イベント・体験'],
  '축제·공연·전시': ['Festivals, shows & exhibitions', '庆典·演出·展览', 'お祭り・公演・展示'],
};

const KEYWORD_NAMES = {
  봄꽃: ['spring flowers', '春花', '春の花'],
  물놀이: ['water fun', '玩水', '水遊び'],
  가을꽃: ['autumn flowers', '秋花', '秋の花'],
  독서: ['books', '读书', '読書'],
  '눈꽃·얼음': ['snow & ice', '雪花·冰', '雪・氷'],
  크리스마스: ['Christmas', '圣诞', 'クリスマス'],
  나들이: ['outings', '出游', 'お出かけ'],
  야경: ['night views', '夜景', '夜景'],
  먹거리: ['food', '美食', 'グルメ'],
  역사탐방: ['history', '历史探访', '歴史めぐり'],
};

const WEATHER = {
  맑음: ['Clear', '晴', '晴れ'],
  '대체로 맑음': ['Mostly clear', '大致晴朗', 'おおむね晴れ'],
  '구름 조금': ['Partly cloudy', '少云', '晴れ時々曇り'],
  흐림: ['Cloudy', '阴', '曇り'],
  안개: ['Fog', '雾', '霧'],
  이슬비: ['Drizzle', '毛毛雨', '霧雨'],
  비: ['Rain', '雨', '雨'],
  눈: ['Snow', '雪', '雪'],
  소나기: ['Showers', '阵雨', 'にわか雨'],
  뇌우: ['Thunderstorm', '雷雨', '雷雨'],
};

const WEEKDAYS = {
  일: ['Sun', '周日', '日'],
  월: ['Mon', '周一', '月'],
  화: ['Tue', '周二', '火'],
  수: ['Wed', '周三', '水'],
  목: ['Thu', '周四', '木'],
  금: ['Fri', '周五', '金'],
  토: ['Sat', '周六', '土'],
};
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// 그대로 맞바꾸는 문구.
const PHRASES = {
  ...KINDS,
  전국: ['All of Korea', '全国', '全国'],
  '본문 바로가기': ['Skip to content', '跳到正文', '本文へスキップ'],
  '미리보기: 지금은 샘플 데이터예요. 날짜와 내용은 실제와 다를 수 있어요.': [
    'Preview: this is sample data. Dates and details may differ from the real events.',
    '预览：当前为示例数据，日期和内容可能与实际不同。',
    'プレビュー：現在はサンプルデータです。日付や内容は実際と異なる場合があります。',
  ],
  페스타나우: ['FestaNow', 'FestaNow', 'FestaNow'],
  '행사 검색': ['Search events', '搜索活动', 'イベント検索'],
  '이번 주말 어디 가지? 🎉': ['Where to go this weekend? 🎉', '这个周末去哪儿？🎉', '今週末どこ行く？🎉'],
  '전국 축제·공연·전시 일정을 지도로 한눈에': [
    'Festivals, shows & exhibitions across Korea on one map',
    '全韩国庆典、演出、展览日程，一张地图尽览',
    '韓国全土のお祭り・公演・展示を地図でひと目で',
  ],
  '테마별 행사': ['Events by theme', '按主题看活动', 'テーマ別イベント'],
  '월별 축제': ['Festivals by month', '按月份看庆典', '月別のお祭り'],
  '지역별 축제·공연': ['Festivals & shows by region', '按地区看庆典·演出', '地域別のお祭り・公演'],
  '지역별 행사': ['Events by region', '按地区看活动', '地域別イベント'],
  '문의·제보': ['Contact & corrections', '咨询·纠错', 'お問い合わせ・情報提供'],
  문의하기: ['Contact us', '联系我们', 'お問い合わせ'],
  '행사 이름, 장소로 검색': ['Search by event name or place', '按活动名称或地点搜索', 'イベント名・場所で検索'],
  지역: ['Region', '地区', '地域'],
  기간: ['Dates', '日期', '期間'],
  종류: ['Type', '类型', '種類'],
  '전체 기간': ['Any time', '全部日期', '全期間'],
  오늘: ['Today', '今天', '今日'],
  '이번 주말': ['This weekend', '本周末', '今週末'],
  '7일 안': ['Next 7 days', '7天内', '7日以内'],
  '이번 달': ['This month', '本月', '今月'],
  '모든 종류': ['All types', '全部类型', 'すべての種類'],
  '검색 조건': ['Search filters', '搜索条件', '検索条件'],
  '보기 방식': ['View', '查看方式', '表示方法'],
  목록: ['List', '列表', 'リスト'],
  지도: ['Map', '地图', '地図'],
  '지금 있는 곳에서 가까운 축제·공연·전시를 가까운 순으로 보여 드려요. 위치 사용을 허용하면 바로 정렬되고, 위치는 이 기기에서만 쓰고 저장하지 않아요.': [
    'Festivals, shows and exhibitions near you, closest first. Allow location access to sort right away. Your location is used only on this device and never stored.',
    '按距离由近到远显示你附近的庆典、演出和展览。允许使用位置后立即排序，位置仅在本设备上使用，不会保存。',
    '今いる場所から近いお祭り・公演・展示を近い順に表示します。位置情報を許可するとすぐに並び替わります。位置情報はこの端末でのみ使い、保存しません。',
  ],
  '추천 축제': ['Suggested', '推荐', 'おすすめ'],
  키워드: ['themes', '主题', 'キーワード'],
  '바로가기': ['Shortcuts', '快捷链接', 'ショートカット'],
  '시·군·구별 행사': ['Events by city', '按市郡区看活动', '市郡区別イベント'],
  '🔥 지금 많이 찾는 축제': ['🔥 Trending festivals', '🔥 热门庆典', '🔥 いま人気のお祭り'],
  '이전 축제': ['Previous festivals', '上一个', '前へ'],
  '다음 축제': ['Next festivals', '下一个', '次へ'],
  '한국관광공사 · 많이 본 순': ['Korea Tourism Organization · most viewed', '韩国观光公社 · 浏览最多', '韓国観光公社・閲覧数順'],
  '관광공사 많이 본 순 · 블로그 글 수': ['Most viewed · blog posts', '浏览最多 · 博客文章数', '閲覧数順・ブログ投稿数'],
  '블로그 글 수 · 최근 7일': ['Blog posts · last 7 days', '博客文章数 · 最近7天', 'ブログ投稿数・直近7日'],
  무료만: ['Free only', '仅限免费', '無料のみ'],
  '📍 내 주변 순으로': ['📍 Sort by distance', '📍 按距离排序', '📍 近い順に並べる'],
  '📍 위치 찾는 중…': ['📍 Finding your location…', '📍 正在定位…', '📍 位置を取得中…'],
  '📍 가까운 순 해제': ['📍 Stop sorting by distance', '📍 取消按距离排序', '📍 近い順を解除'],
  '조건에 맞는 행사가 없어요.': ['No events match these filters.', '没有符合条件的活动。', '条件に合うイベントがありません。'],
  '조건 초기화': ['Reset filters', '重置条件', '条件をリセット'],
  '행사 지도': ['Event map', '活动地图', 'イベント地図'],
  날씨: ['Weather', '天气', '天気'],
  '날씨와 광고': ['Weather & ads', '天气和广告', '天気と広告'],
  '날씨 예보': ['Weather forecast', '天气预报', '天気予報'],
  무료: ['Free', '免费', '無料'],
  '지도 위치 없음': ['No map location', '无地图位置', '地図の位置なし'],
  '진행 중': ['On now', '进行中', '開催中'],
  '오늘 마지막': ['Last day', '今天最后一天', '本日最終日'],
  '내일 시작': ['Starts tomorrow', '明天开始', '明日から'],
  종료: ['Ended', '已结束', '終了'],
  '전국 오늘 날씨': ['Weather today', '全国今日天气', '全国の今日の天気'],
  '낮 최고': ['Daytime high', '最高气温', '最高気温'],
  '지역을 누르면 그 지역 행사와 주간 예보가 나와요': [
    'Tap a region to see its events and weekly forecast',
    '点击地区，查看该地区活动和一周预报',
    '地域を押すと、その地域のイベントと週間予報が見られます',
  ],
  '오늘 날씨': ['Today', '今日天气', '今日の天気'],
  '⚡ 야외 행사는 공지를 확인하세요': ['⚡ Check notices for outdoor events', '⚡ 户外活动请留意公告', '⚡ 屋外イベントはお知らせを確認してください'],
  '⛄ 눈 소식, 미끄럼 조심하세요': ['⛄ Snow expected, watch your step', '⛄ 有雪，小心路滑', '⛄ 雪の予報、足元に注意'],
  '☔ 우산 챙기세요': ['☔ Bring an umbrella', '☔ 记得带伞', '☔ 傘を忘れずに'],
  '🥤 더워요, 물 챙기세요': ['🥤 Hot day, bring water', '🥤 天气炎热，记得带水', '🥤 暑いので水分補給を'],
  '🧣 쌀쌀해요, 따뜻하게 입으세요': ['🧣 Chilly, dress warmly', '🧣 天气转凉，注意保暖', '🧣 肌寒いので暖かい服装で'],
  '🌂 작은 우산 있으면 좋아요': ['🌂 A small umbrella may help', '🌂 最好带把小伞', '🌂 折りたたみ傘があると安心'],
  '😊 나들이하기 좋아요': ['😊 Great day for an outing', '😊 适合出游', '😊 お出かけ日和です'],
  위치: ['Breadcrumb', '当前位置', '現在地'],
  '행사 내용': ['Program', '活动内容', 'イベント内容'],
  '부대 행사': ['Side events', '配套活动', '関連イベント'],
  '행사 소개': ['About', '活动介绍', 'イベント紹介'],
  시간: ['Time', '时间', '時間'],
  장소: ['Venue', '地点', '会場'],
  주소: ['Address', '地址', '住所'],
  요금: ['Price', '费用', '料金'],
  '카카오맵 길찾기': ['Directions (KakaoMap)', '用KakaoMap导航', 'カカオマップで経路検索'],
  '네이버 지도': ['Naver Map', 'Naver地图', 'NAVERマップ'],
  '공식·예매 정보': ['Official site & tickets', '官网·购票信息', '公式・予約情報'],
  공유하기: ['Share', '分享', '共有'],
  '링크 복사됨': ['Link copied', '链接已复制', 'リンクをコピーしました'],
  '일정과 요금은 주최 측 사정으로 바뀔 수 있어요. 방문 전에 공식 안내를 확인하세요.': [
    'Dates and prices may change. Please check the official notice before you go.',
    '日程和费用可能因主办方原因变动，出行前请确认官方公告。',
    '日程や料金は主催者の都合で変更される場合があります。お出かけ前に公式案内をご確認ください。',
  ],
  '페이지를 찾을 수 없어요': ['Page not found', '找不到该页面', 'ページが見つかりません'],
  '행사가 끝나 정보가 내려갔을 수 있어요.': ['The event may have ended and its page was removed.', '活动可能已结束，信息已下线。', 'イベントが終了し、情報が削除された可能性があります。'],
  '전체 행사 보기': ['See all events', '查看全部活动', 'すべてのイベントを見る'],
  '행사 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.': [
    "Couldn't load events. Please try again in a moment.",
    '无法加载活动信息，请稍后再试。',
    'イベント情報を読み込めませんでした。しばらくしてからもう一度お試しください。',
  ],
  '이 브라우저에서는 위치를 사용할 수 없어요.': ["Location isn't available in this browser.", '此浏览器无法使用位置信息。', 'このブラウザでは位置情報を使えません。'],
  '위치를 가져오지 못했어요. 브라우저의 위치 권한을 확인해 주세요.': [
    "Couldn't get your location. Please check your browser's location permission.",
    '无法获取位置，请检查浏览器的位置权限。',
    '位置情報を取得できませんでした。ブラウザの位置情報の許可を確認してください。',
  ],
  '내 주변 축제': ['Festivals near you', '附近的庆典', '近くのお祭り'],
  '이번 주말 축제·공연': ['Festivals & shows this weekend', '本周末庆典·演出', '今週末のお祭り・公演'],
  '이달의 축제·공연·전시': ["This month's festivals, shows & exhibitions", '本月庆典·演出·展览', '今月のお祭り・公演・展示'],
  '날씨:': ['Weather:', '天气：', '天気：'],
};

// 언어별 문장 틀. 앞의 정규식에 걸리면 뒤 함수가 그 언어 문장을 만든다.
// p: 지역 이름 번역(모르는 시·군·구 이름은 한글 그대로), w: 종류 복수형, i: 언어 번호.
const P = Object.keys(PLACES).sort((a, b) => b.length - a.length).join('|');
const W = Object.keys(KINDS_PLURAL).sort((a, b) => b.length - a.length).join('|');
const WX = Object.keys(WEATHER).sort((a, b) => b.length - a.length).join('|');
const DOW = Object.keys(WEEKDAYS).join('');

function pick(map, key, i) {
  return map[key]?.[i] ?? key;
}
const place = (s, i) => pick(PLACES, s, i);
const kind = (s, i) => pick(KINDS_PLURAL, s, i);
const kw = (s, i) => pick(KEYWORD_NAMES, s, i);
const month = (m, i) => (i === 0 ? MONTHS_EN[Number(m) - 1] : `${m}月`);
// 일본어는 "ソウルの", 중국어는 붙여 쓰고, 영어는 쉼표·전치사로 잇는다.
const jaOf = (s) => (s ? `${s}の` : '');

const RULES = [
  // 목록 제목(listHeading)
  [/^(.+?) #(.+) 축제·행사$/, (m, i) => [`#${kw(m[2], 0)} festivals & events · ${place(m[1], 0)}`, `${place(m[1], 1)} #${kw(m[2], 1)} 庆典·活动`, `${jaOf(place(m[1], 2))}#${kw(m[2], 2)} お祭り・イベント`][i]],
  [new RegExp(`^내 주변 (${W})$`), (m, i) => [`${kind(m[1], 0)} near you`, `附近的${kind(m[1], 1)}`, `近くの${kind(m[1], 2)}`][i]],
  [new RegExp(`^(\\d{1,2})월 (.+?) (${W}) 일정$`), (m, i) => [`${kind(m[3], 0)} in ${place(m[2], 0)}, ${month(m[1], 0)}`, `${m[1]}月${place(m[2], 1)}${kind(m[3], 1)}日程`, `${m[1]}月の${jaOf(place(m[2], 2))}${kind(m[3], 2)}日程`][i]],
  [new RegExp(`^오늘 (.+?) (${W})$`), (m, i) => [`${kind(m[2], 0)} today · ${place(m[1], 0)}`, `今天${place(m[1], 1)}的${kind(m[2], 1)}`, `今日の${jaOf(place(m[1], 2))}${kind(m[2], 2)}`][i]],
  [new RegExp(`^(.+?) 이번 주말 (${W})$`), (m, i) => [`${kind(m[2], 0)} this weekend · ${place(m[1], 0)}`, `${place(m[1], 1)}本周末${kind(m[2], 1)}`, `今週末の${jaOf(place(m[1], 2))}${kind(m[2], 2)}`][i]],
  [new RegExp(`^(.+?) 7일 안 (${W}) 일정$`), (m, i) => [`${kind(m[2], 0)} in the next 7 days · ${place(m[1], 0)}`, `${place(m[1], 1)}7天内${kind(m[2], 1)}日程`, `${jaOf(place(m[1], 2))}7日以内の${kind(m[2], 2)}`][i]],
  [new RegExp(`^(.+?) (${W}) 일정$`), (m, i) => [`${kind(m[2], 0)} in ${place(m[1], 0)}`, `${place(m[1], 1)}${kind(m[2], 1)}日程`, `${jaOf(place(m[1], 2))}${kind(m[2], 2)}日程`][i]],
  // 바로가기·바닥글 링크
  [/^(.+?) 이번 주말$/, (m, i) => [`This weekend · ${place(m[1], 0)}`, `${place(m[1], 1)}本周末`, `今週末の${place(m[1], 2)}`][i]],
  [/^(?:(.+?) )?(\d{1,2})월 축제$/, (m, i) => [`${month(m[2], 0)} festivals${m[1] ? ` · ${place(m[1], 0)}` : ''}`, `${m[1] ? place(m[1], 1) : ''}${m[2]}月庆典`, `${m[1] ? jaOf(place(m[1], 2)) : ''}${m[2]}月のお祭り`][i]],
  [/^#(.+) 축제$/, (m, i) => [`#${kw(m[1], 0)} festivals`, `#${kw(m[1], 1)} 庆典`, `#${kw(m[1], 2)} お祭り`][i]],
  [/^#(.+)$/, (m, i) => (KEYWORD_NAMES[m[1]] ? `#${kw(m[1], i)}` : null)],
  [new RegExp(`^(${P}) (${W})$`), (m, i) => [`${kind(m[2], 0)} in ${place(m[1], 0)}`, `${place(m[1], 1)}${kind(m[2], 1)}`, `${jaOf(place(m[1], 2))}${kind(m[2], 2)}`][i]],
  // 행사 페이지
  [/^이 행사는 끝났어요\. 아래에서 (.+)의 다른 행사를 찾아보세요\.$/, (m, i) => [`This event has ended. See other events in ${place(m[1], 0)} below.`, `该活动已结束。请在下方查看${place(m[1], 1)}的其他活动。`, `このイベントは終了しました。下で${place(m[1], 2)}のほかのイベントを探してみてください。`][i]],
  [/^(.+)의 다른 행사$/, (m, i) => [`More events in ${place(m[1], 0)}`, `${place(m[1], 1)}的其他活动`, `${place(m[1], 2)}のほかのイベント`][i]],
  [/^지금 (.+)에서 열리는 행사$/, (m, i) => [`Happening now in ${place(m[1], 0)}`, `${place(m[1], 1)}正在举办的活动`, `いま${place(m[1], 2)}で開催中のイベント`][i]],
  [/^(.+) 지도에서 보기$/, (m, i) => [`Show ${m[1]} on the map`, `在地图上查看${m[1]}`, `${m[1]}を地図で見る`][i]],
  // 행사 수
  [/^(\d+)개 행사( · 가까운 순)?( · 위치를 허용하면 가까운 순으로 보여 드려요)?$/, (m, i) => {
    const n = Number(m[1]);
    const base = [`${n} event${n === 1 ? '' : 's'}`, `${n}个活动`, `${n}件のイベント`][i];
    const near = m[2] ? [' · nearest first', ' · 由近到远', ' · 近い順'][i] : '';
    const ask = m[3] ? [' · allow location to sort by distance', ' · 允许定位即可按距离排序', ' · 位置情報を許可すると近い順に並びます'][i] : '';
    return base + near + ask;
  }],
  // 날씨
  [new RegExp(`^(${P}) 날씨$`), (m, i) => [`Weather · ${place(m[1], 0)}`, `${place(m[1], 1)}天气`, `${place(m[1], 2)}の天気`][i]],
  [new RegExp(`^(${P}) 오늘$`), (m, i) => [`${place(m[1], 0)} today`, `${place(m[1], 1)}今天`, `${place(m[1], 2)} 今日`][i]],
  [/^지금 (-?\d+)°$/, (m, i) => [`Now ${m[1]}°`, `现在 ${m[1]}°`, `現在 ${m[1]}°`][i]],
  [new RegExp(`^(${WX})( · 비 (\\d+)%)?$`), (m, i) => WEATHER[m[1]][i] + (m[2] ? rain(m[3], i) : '')],
  [new RegExp(`^(${P}) (${WX}) (.+)$`), (m, i) => `${place(m[1], i)} ${WEATHER[m[2]][i]} ${m[3]}`],
  [/^주말 (.+)$/, (m, i) => `${['Weekend', '周末', '週末'][i]} ${m[1]}`],
  // 카드 날짜 칸
  [/^(\d{1,2})월$/, (m, i) => month(m[1], i)],
  [new RegExp(`^([${DOW}]) (시작|마감)$`), (m, i) => {
    const d = WEEKDAYS[m[1]][i];
    const start = m[2] === '시작';
    return [`${start ? 'from' : 'until'} ${d}`, `${d}${start ? '开始' : '结束'}`, `${d} ${start ? '開始' : '終了'}`][i];
  }],
  // 빵부스러기(서울 축제 → 지역 링크)
  [new RegExp(`^(${P})$`), (m, i) => place(m[1], i)],
  [/^© (\d{4}) 페스타나우$/, (m) => `© ${m[1]} FestaNow`],
  [/^지도: (.+)$/, (m, i) => `${['Map', '地图', '地図'][i]}: ${m[1]}`],
];

function rain(pct, i) {
  return [` · rain ${pct}%`, ` · 降水 ${pct}%`, ` · 降水 ${pct}%`][i];
}

// 문장 중간에 끼는 조각: 날짜 뒤 요일 "(금)", 날씨 줄의 " · 비 30%".
const INLINE = [
  [new RegExp(`\\(([${DOW}])\\)`, 'g'), (i) => (_, d) => `(${WEEKDAYS[d][i]})`],
  [/ · 비 (\d+)%/g, (i) => (_, p) => rain(p, i)],
];

const HANGUL = /[가-힣]/;

// 한 줄(텍스트 노드·속성 값)을 번역한다. 모르는 문구는 그대로 돌려준다. 앞뒤 공백은 지킨다.
export function translate(text, lang, { weekday = false, placePrefix = false } = {}) {
  const i = IDX[lang];
  if (i === undefined || !text || !HANGUL.test(text)) return text;
  const [, lead, core, tail] = String(text).match(/^(\s*)([\s\S]*?)(\s*)$/);
  let out = PHRASES[core]?.[i];
  if (out === undefined && weekday && WEEKDAYS[core]) out = WEEKDAYS[core][i];
  if (out === undefined) {
    for (const [re, fn] of RULES) {
      const m = core.match(re);
      if (!m) continue;
      const r = fn(m, i);
      if (r != null) {
        out = r;
        break;
      }
    }
  }
  if (out === undefined) {
    out = core;
    // 카드 장소 "서울 강남구 · 코엑스": 앞의 시·도 이름만 바꾼다.
    const m = placePrefix && core.match(new RegExp(`^(${P})(?= |$)`));
    if (m) out = place(m[1], i) + core.slice(m[1].length);
    for (const [re, fn] of INLINE) out = out.replace(re, fn(i));
  }
  return lead + out + tail;
}

// 저장된 값·주소의 ?lang= 값 중 쓸 수 있는 언어 코드.
export function normalizeLang(value) {
  const v = String(value || '').toLowerCase().slice(0, 2);
  return LANG_CODES.includes(v) ? v : '';
}

// 행사 이름·소개처럼 사전으로 못 바꾸는 글을 위해, 지금 페이지를 구글 번역으로 여는 주소.
export function googleTranslateUrl(lang, url) {
  const l = LANGS.find((x) => x.code === lang);
  if (!l?.google) return '';
  return `https://translate.google.com/translate?sl=ko&tl=${l.google}&u=${encodeURIComponent(url)}`;
}

export const NOTE = {
  en: ['Event names and details are in Korean.', 'Translate them with Google'],
  zh: ['活动名称和详情为韩文。', '用谷歌翻译'],
  ja: ['イベント名や詳細は韓国語です。', 'Google翻訳で読む'],
};

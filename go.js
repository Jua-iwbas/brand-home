// 브랜드 홈 바로가기 - 웹 서비스
// 무신사 공유 링크를 받아서 그 브랜드의 공식 홈페이지로 보내줘요.
//
// 사용법
//   /api/go?url=<무신사 공유 링크>              → 공식 홈페이지로 바로 이동
//   /api/go?url=<무신사 공유 링크>&format=json  → 브랜드 정보만 돌려줌 (스크랩 페이지용)
//   /api/go?brand=<브랜드ID>&set=<홈페이지 주소> → 주소 고치기 (저장소 연결 시)

// ===== 1. 내 브랜드 주소록 =====
// 왼쪽은 무신사 주소의 브랜드 ID (musinsa.com/brand/여기), 오른쪽은 공식 홈페이지
// 브랜드를 추가하려면 같은 모양으로 한 줄씩 늘리면 돼요.
const BRANDS = {
  aakam: { name: '아캄', home: 'https://aakam.kr' },
  ertr: { name: '에르트르', home: 'https://ertr-shop.com' },
};

// ===== 2. 검색 결과에서 공식몰이 아니라고 보고 건너뛸 사이트 =====
const SKIP = [
  'musinsa.com', 'naver.com', 'naver.me', '29cm.co.kr', 'wconcept.co.kr',
  'kream.co.kr', 'ably.co.kr', 'zigzag.kr', 'coupang.com', 'ssg.com',
  'lotteon.com', 'gmarket.co.kr', '11st.co.kr', 'auction.co.kr',
  'ssfshop.com', 'lfmall.co.kr', 'hfashionmall.com', 'thehyundai.com',
  'instagram.com', 'facebook.com', 'youtube.com', 'x.com', 'twitter.com',
  'pinterest.com', 'tistory.com', 'daum.net', 'google.com',
  'namu.wiki', 'wikipedia.org', 'brunch.co.kr', 'velog.io',
];

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/131.0 Safari/537.36';

// 무신사 링크 → 브랜드 ID와 이름
async function findBrand(shared) {
  const r = await fetch(shared, { redirect: 'follow', headers: { 'User-Agent': UA } });
  const finalUrl = r.url || shared;

  // 브랜드 페이지를 공유한 경우: 주소에 브랜드 ID가 있음
  const fromUrl = finalUrl.match(/musinsa\.com\/brand\/([a-z0-9_-]+)/i);
  if (fromUrl) return { slug: fromUrl[1].toLowerCase(), name: null };

  // 상품 페이지를 공유한 경우: 페이지 안의 브랜드 링크를 읽음
  const html = await r.text();
  const m =
    html.match(/[?&]brand=([a-z0-9_-]+)/i) ||
    html.match(/musinsa\.com\/brand\/([a-z0-9_-]+)/i) ||
    html.match(/["']\/brand\/([a-z0-9_-]+)/i);
  if (!m) return null;
  return { slug: m[1].toLowerCase(), name: metaContent(html, 'product:brand') };
}

function metaContent(html, prop) {
  const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']+)`, 'i');
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${prop}["']`, 'i');
  const m = html.match(re1) || html.match(re2);
  return m ? m[1].trim() : null;
}

// 브랜드 ID → 브랜드 이름 (무신사 브랜드 페이지 제목에서)
async function brandName(slug) {
  try {
    const r = await fetch(`https://www.musinsa.com/brand/${slug}`, { headers: { 'User-Agent': UA } });
    const html = await r.text();
    const t = metaContent(html, 'og:title') || (html.match(/<title>([^<]+)/i) || [])[1];
    if (!t) return null;
    return t.split('|')[0].split('(')[0].split(' - ')[0].trim() || null;
  } catch {
    return null;
  }
}

// 네이버 검색(NAVER API HUB)으로 공식 홈페이지 찾기
async function searchHome(query) {
  const id = process.env.NCP_KEY_ID;
  const key = process.env.NCP_KEY;
  if (!id || !key) return null;
  const u =
    'https://naverapihub.apigw.ntruss.com/search/v1/webkr?display=10&query=' +
    encodeURIComponent(query);
  const r = await fetch(u, {
    headers: { 'X-NCP-APIGW-API-KEY-ID': id, 'X-NCP-APIGW-API-KEY': key },
  });
  if (!r.ok) return null;
  const data = await r.json();
  for (const item of data.items || []) {
    try {
      const link = new URL(item.link);
      const host = link.hostname.replace(/^www\./, '');
      const skip = SKIP.some((s) => host === s || host.endsWith('.' + s));
      if (!skip) return link.origin;
    } catch {}
  }
  return null;
}

// (선택) 찾은 주소를 기억하는 저장소 - Upstash Redis를 연결했을 때만 작동
async function store(cmd, ...args) {
  const base = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!base || !token) return null;
  try {
    const path = [cmd, ...args].map(encodeURIComponent).join('/');
    const r = await fetch(`${base}/${path}`, { headers: { Authorization: `Bearer ${token}` } });
    const j = await r.json();
    return j.result ?? null;
  } catch {
    return null;
  }
}

module.exports = async (req, res) => {
  const { url, format, brand, set } = req.query;

  // 주소 고치기
  if (brand && set) {
    const saved = await store('set', 'home:' + brand.toLowerCase(), set);
    return res.json({ ok: saved !== null, brand, home: set });
  }

  if (!url) {
    res.status(400).send('무신사 공유 링크가 필요해요. 예: /api/go?url=https://musinsa.onelink.me/...');
    return;
  }

  let found = null;
  try {
    found = await findBrand(url);
  } catch {}

  if (!found) {
    if (format === 'json') return res.status(404).json({ error: '브랜드를 찾지 못했어요' });
    res.status(404).send('이 링크에서 브랜드를 찾지 못했어요. 브랜드나 상품 화면에서 공유해 주세요.');
    return;
  }

  const { slug } = found;
  const mine = BRANDS[slug];
  let name = (mine && mine.name) || found.name;
  let home = (mine && mine.home) || (await store('get', 'home:' + slug));

  if (!name) name = (await brandName(slug)) || slug;

  let source = mine ? 'list' : home ? 'saved' : null;
  if (!home) {
    home = await searchHome(`${name} 공식 홈페이지`);
    if (home) {
      source = 'search';
      await store('set', 'home:' + slug, home);
    }
  }

  const fallback =
    'https://search.naver.com/search.naver?query=' + encodeURIComponent(`${name} 공식 홈페이지`);

  if (format === 'json') {
    return res.json({ slug, name, home, source, fallback, musinsa: `https://www.musinsa.com/brand/${slug}` });
  }
  res.redirect(302, home || fallback);
};

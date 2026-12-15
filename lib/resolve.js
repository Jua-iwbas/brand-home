// 무신사 공유 링크 → 브랜드 확인 → 공식 홈페이지 찾기
import brands from "../brands.js";

const UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

// 공식 홈페이지가 아닌 곳 (쇼핑몰, 포털, 블로그, 백과사전 등)
const BLOCKED = [
  "musinsa.com", "29cm.co.kr", "wconcept.co.kr", "kream.co.kr", "a-bly.com",
  "zigzag.kr", "coupang.com", "ssg.com", "lotteon.com", "hmall.com",
  "gmarket.co.kr", "11st.co.kr", "auction.co.kr", "interpark.com",
  "thehyundai.com", "shinsegae.com", "hago.kr", "eqlstore.com", "fruitsfamily.com",
  "bunjang.co.kr", "daangn.com", "namu.wiki", "wikipedia.org", "youtube.com",
  "tistory.com", "brunch.co.kr", "blog.naver.com", "cafe.naver.com",
  "post.naver.com", "m.blog.naver.com", "search.naver.com", "news.naver.com",
  "kin.naver.com", "daum.net", "google.com", "facebook.com", "x.com",
  "twitter.com", "pinterest.com", "threads.net", "linkedin.com",
  "bizno.net", "saramin.co.kr", "jobkorea.co.kr", "catch.co.kr", "thevc.kr", "nicebizinfo.com",
  "kisline.com", "wanted.co.kr", "jobplanet.co.kr", "innoforest.co.kr", "dart.fss.or.kr",
];
// 공식몰이 없을 때 차선책으로 쓸 곳 (주소 전체를 그대로 씀)
const SECONDARY = ["instagram.com", "smartstore.naver.com", "brand.naver.com"];

const hostOf = (u) => {
  try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; }
};
const matches = (host, list) => list.some((d) => host === d || host.endsWith("." + d));
const stripTags = (s) => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").trim();

export function firstUrl(text) {
  const m = String(text || "").match(/https?:\/\/[^\s"'<>]+/);
  return m ? m[0] : null;
}

async function get(url) {
  const res = await fetch(url, { redirect: "follow", headers: { "User-Agent": UA, "Accept-Language": "ko-KR,ko" } });
  const html = await res.text();
  return { finalUrl: res.url, html };
}

export function slugFromUrl(u) {
  const m = String(u).match(/musinsa\.com\/brands?\/([A-Za-z0-9_\-]+)/i);
  return m ? m[1].toLowerCase() : null;
}

const SKIP = new Set(["list", "rank", "ranking", "search", "main", "all", "new", "category", "store"]);
const clean = (m) => (m && !SKIP.has(m[1].toLowerCase()) ? m[1].toLowerCase() : null);

// 상품 페이지 HTML에서 브랜드 ID 찾기 (가장 확실한 것부터)
export function slugFromHtml(html) {
  const h = html.replace(/\\\//g, "/"); // JSON 안의 \/ 를 / 로
  const patterns = [
    /"brand"\s*:\s*"([A-Za-z0-9_\-]+)"/,                // "brand":"aakam"
    /"brandId"\s*:\s*"([A-Za-z0-9_\-]+)"/,
    /"brandCode"\s*:\s*"([A-Za-z0-9_\-]+)"/,
    /[?&]brand=([A-Za-z0-9_\-]+)/,                       // ?brand=aakam
    /musinsa\.com\/brands?\/([A-Za-z0-9_\-]+)/i,         // https://www.musinsa.com/brand/aakam
    /["'(]\/brands?\/([A-Za-z0-9_\-]+)/i,                // href="/brand/aakam"
  ];
  for (const re of patterns) {
    const slug = clean(h.match(re));
    if (slug) return slug;
  }
  return null;
}

// 상품 번호로 무신사 상품 정보 API에서 브랜드 찾기 (HTML에서 못 찾았을 때)
async function slugFromGoodsApi(productUrl) {
  const m = String(productUrl).match(/products?\/(\d+)/) || String(productUrl).match(/goods\/(\d+)/);
  if (!m) return null;
  try {
    const res = await fetch(`https://goods-detail.musinsa.com/api2/goods/${m[1]}`, { headers: { "User-Agent": UA } });
    if (!res.ok) return null;
    const j = await res.json();
    const d = j.data || j;
    const v = d.brand || d.brandId || (d.brandInfo && (d.brandInfo.brand || d.brandInfo.brandId));
    return typeof v === "string" ? v.toLowerCase() : null;
  } catch { return null; }
}

export function nameFromHtml(html) {
  const og = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)
    || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i);
  const title = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  let name = (og && og[1]) || (title && title[1]) || "";
  name = stripTags(name)
    .split(/\s[|\-–]\s/)[0]               // "푸마 - 무신사" → "푸마"
    .replace(/무신사|MUSINSA|공식\s*스토어|브랜드\s*스토어/gi, "")
    .trim();
  return name || null;
}

const DESKTOP_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

// 공유 링크(onelink)가 중간 안내 페이지에서 멈췄을 때, 그 안에 숨은 무신사 주소 꺼내기
export function musinsaUrlFromHtml(html) {
  let h = html.replace(/\\\//g, "/");
  try { h = h + " " + decodeURIComponent(h.replace(/%(?![0-9A-Fa-f]{2})/g, "%25")); } catch {}
  const m = h.match(/https?:\/\/(?:www\.)?musinsa\.com\/(?:brands?\/[A-Za-z0-9_\-]+|products?\/\d+|app\/goods\/\d+)/i);
  if (m) return m[0];
  const g = h.match(/(?:goodsNo|goods_no|productId)["'=:\s]+["']?(\d{5,})/i);
  return g ? `https://www.musinsa.com/products/${g[1]}` : null;
}

// 브랜드 확인: { slug, name }
export async function identifyBrand(input) {
  const url = firstUrl(input);
  if (!url) throw new Error("링크를 찾지 못했어요");
  let page = await get(url);
  // 무신사로 안 넘어갔으면 → PC 브라우저처럼 다시 접속 → 그래도 안 되면 페이지 안의 무신사 주소 사용
  if (!/musinsa\.com/i.test(page.finalUrl)) {
    try {
      const res = await fetch(url, { redirect: "follow", headers: { "User-Agent": DESKTOP_UA, "Accept-Language": "ko-KR,ko" } });
      const html = await res.text();
      if (/musinsa\.com/i.test(res.url)) page = { finalUrl: res.url, html };
    } catch {}
  }
  if (!/musinsa\.com/i.test(page.finalUrl)) {
    const inner = musinsaUrlFromHtml(page.html);
    if (inner) page = await get(inner.replace("/app/goods/", "/products/"));
  }
  let slug = slugFromUrl(page.finalUrl);
  let html = page.html;
  if (!slug) {
    slug = slugFromHtml(html) || (await slugFromGoodsApi(page.finalUrl)); // 상품 페이지 → 브랜드
    if (!slug) throw new Error("무신사 브랜드를 알아내지 못했어요");
    html = (await get(`https://www.musinsa.com/brand/${slug}`)).html;
  }
  return { slug, name: nameFromHtml(html) || slug };
}

// 검색 결과에서 공식 홈페이지 고르기
// 브랜드와 관련 있는 결과만 씀. 이름 전체뿐 아니라 첫 단어(핵심 단어)로도 확인
// 예) "판타지나 어드벤처 (PANTASINA ADVENTURE)" → 핵심 단어: 판타지나, pantasina
const squash = (t) => String(t || "").toLowerCase().replace(/<[^>]+>/g, "").replace(/[^a-z0-9가-힣]/g, "");
const TLD = new Set(["com", "co", "kr", "net", "org", "shop", "store", "io", "jp", "me", "us", "official", "www", "m"]);
export function pickHomepage(items, slug, name = "") {
  const key = squash(slug);
  const engFull = (String(name).match(/\(([^)]+)\)/) || [])[1] || "";
  const korFull = String(name).replace(/\(.*?\)/g, "").trim();
  const firstWord = (t) => squash(String(t).trim().split(/\s+/)[0]);
  const core = [firstWord(engFull), firstWord(korFull), squash(engFull), squash(korFull)].filter((w) => w.length >= 3);
  const coreLatin = [...new Set([key, ...core.filter((w) => /^[a-z0-9]+$/.test(w))])].filter((w) => w.length >= 3);
  const scored = [];
  for (const it of items) {
    const host = hostOf(it.link);
    if (!host || matches(host, BLOCKED)) continue;
    // 도메인의 이름 부분: pantasina.com → pantasina, ertr-shop.com → ertrshop
    const label = host.split(".").filter((x) => !TLD.has(x)).map(squash).join("");
    const text = squash(it.title) + squash(it.description) + squash(it.link);
    const inHost = label.length >= 3 && coreLatin.some((w) => label.includes(w) || (label.length >= 4 && w.startsWith(label)));
    const inText = core.some((w) => text.includes(w));
    if (!inHost && !inText) continue; // 브랜드와 무관 → 버림
    const secondary = matches(host, SECONDARY);
    const score = (inHost ? 4 : 0) + (inText ? 2 : 0) - (secondary ? 3 : 0);
    scored.push({ url: secondary ? it.link : new URL(it.link).origin + "/", score });
  }
  scored.sort((a, b) => b.score - a.score);
  const candidates = [...new Set(scored.map((x) => x.url))].slice(0, 5);
  // 공식몰로 바로 쓰는 건 "주소에 브랜드 이름이 있는 곳"만. 글자만 겹치는 곳은 후보로만 둠
  const best = scored.find((x) => x.score >= 4);
  return { homepage: best ? best.url : null, candidates, coreLatin };
}

// 브랜드 이름으로 주소를 짐작해서 직접 접속해 확인 (예: pantasina → pantasina.com)
const PARKED = /for sale|domain is|buy this domain|parked|sedo|godaddy|hugedomains|dan\.com|도메인 판매|도메인을 구매/i;
export function guessDomains(coreLatin) {
  const out = [];
  for (const w of coreLatin.slice(0, 3)) {
    for (const t of [".com", ".co.kr", ".kr", ".shop", ".store", "-shop.com", "official.com"]) out.push(`https://${w}${t}/`);
  }
  return [...new Set(out)];
}
async function verifyDomain(url, words) {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    const res = await fetch(url, { redirect: "follow", signal: ctrl.signal, headers: { "User-Agent": UA } });
    clearTimeout(timer);
    if (!res.ok) return null;
    const html = (await res.text()).slice(0, 300000);
    if (PARKED.test(html.slice(0, 20000))) return null;
    const flat = squash(html);
    if (!words.some((w) => flat.includes(w))) return null;
    return new URL(res.url).origin + "/";
  } catch { return null; }
}
async function findByGuess(coreLatin, words) {
  const urls = guessDomains(coreLatin);
  const results = await Promise.all(urls.map((u) => verifyDomain(u, words)));
  return results.find(Boolean) || null; // 짐작 목록 순서대로 첫 번째 성공
}

async function search(query) {
  const id = process.env.NAVER_API_KEY_ID, key = process.env.NAVER_API_KEY;
  if (!id || !key) return { items: [], error: "Vercel에 NAVER_API_KEY_ID / NAVER_API_KEY 설정이 없어요" };
  const u = `https://naverapihub.apigw.ntruss.com/search/v1/webkr?display=20&query=${encodeURIComponent(query)}`;
  try {
    const res = await fetch(u, { headers: { "X-NCP-APIGW-API-KEY-ID": id.trim(), "X-NCP-APIGW-API-KEY": key.trim() } });
    const text = await res.text();
    if (!res.ok) return { items: [], error: `네이버 검색 오류 ${res.status}: ${text.slice(0, 200)}` };
    const data = JSON.parse(text);
    return { items: data.items || [], error: (data.items || []).length ? null : "검색 결과 0건" };
  } catch (e) {
    return { items: [], error: "네이버 검색 연결 실패: " + e.message };
  }
}

// 전체 흐름: { slug, name, homepage, source, candidates }
export async function resolve(input) {
  const { slug, name } = await identifyBrand(input);
  if (brands[slug]) return { slug, name, homepage: brands[slug], source: "list", candidates: [brands[slug]] };
  const short = name.replace(/\s*\(.*?\)\s*/g, " ").trim() || name;
  const eng = (name.match(/\(([^)]+)\)/) || [])[1];
  let { items, error } = await search(`${short} 공식 홈페이지`);
  let picked = pickHomepage(items, slug, name);
  for (const q of [short, eng && `${eng} official`].filter(Boolean)) {
    if (picked.homepage) break;
    const more = await search(q);
    picked = pickHomepage([...items, ...more.items], slug, name);
    items = [...items, ...more.items];
    error = more.error || error;
  }
  let { homepage, candidates } = picked;
  if (!homepage) {
    const words = [...new Set([...(picked.coreLatin || []), squash(short).length >= 2 ? squash(short) : null].filter(Boolean))];
    const guessed = await findByGuess(picked.coreLatin || [squash(slug)], words);
    if (guessed) { homepage = guessed; candidates = [guessed, ...candidates.filter((c) => c !== guessed)].slice(0, 5); error = null; }
  }
  return { slug, name, homepage, source: homepage ? "search" : "none", candidates,
    searchError: homepage ? undefined : (error || "브랜드와 관련된 사이트를 찾지 못했어요") };
}

// 문제 확인용: /api/brand?url=...&debug=1
export async function debug(input) {
  const url = firstUrl(input);
  const { finalUrl, html } = await get(url);
  const around = (word) => { const i = html.indexOf(word); return i < 0 ? null : html.slice(Math.max(0, i - 80), i + 120); };
  return {
    input: url, finalUrl, htmlLength: html.length,
    slugFromUrl: slugFromUrl(finalUrl), slugFromHtml: slugFromHtml(html),
    title: (html.match(/<title[^>]*>([^<]*)/i) || [])[1] || null,
    sampleBrand: around("brand"),
  };
}

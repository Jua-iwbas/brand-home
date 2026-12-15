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

// 브랜드 확인: { slug, name }
export async function identifyBrand(input) {
  const url = firstUrl(input);
  if (!url) throw new Error("링크를 찾지 못했어요");
  const first = await get(url);
  let slug = slugFromUrl(first.finalUrl);
  let html = first.html;
  if (!slug) {
    slug = slugFromHtml(html) || (await slugFromGoodsApi(first.finalUrl)); // 상품 페이지 → 브랜드
    if (!slug) throw new Error("무신사 브랜드를 알아내지 못했어요");
    html = (await get(`https://www.musinsa.com/brand/${slug}`)).html;
  }
  return { slug, name: nameFromHtml(html) || slug };
}

// 검색 결과에서 공식 홈페이지 고르기
export function pickHomepage(items, slug) {
  const primary = [], secondary = [];
  for (const it of items) {
    const host = hostOf(it.link);
    if (!host || matches(host, BLOCKED)) continue;
    if (matches(host, SECONDARY)) secondary.push(it.link);
    else primary.push(new URL(it.link).origin + "/");
  }
  // 도메인에 브랜드 영문명이 들어간 곳을 가장 먼저
  const key = slug.replace(/[^a-z0-9]/g, "");
  primary.sort((a, b) => (hostOf(b).replace(/[^a-z0-9]/g, "").includes(key) ? 1 : 0) - (hostOf(a).replace(/[^a-z0-9]/g, "").includes(key) ? 1 : 0));
  const candidates = [...new Set([...primary, ...secondary])].slice(0, 5);
  return { homepage: candidates[0] || null, candidates };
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
  const short = name.replace(/\s*\(.*?\)\s*/g, " ").trim() || name; // "판타지나 어드벤처 (PANTASINA ...)" → "판타지나 어드벤처"
  const { items, error } = await search(`${short} 공식 홈페이지`);
  const { homepage, candidates } = pickHomepage(items, slug);
  return { slug, name, homepage, source: homepage ? "search" : "none", candidates, searchError: homepage ? undefined : error };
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

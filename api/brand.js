import { resolve, debug } from "../lib/resolve.js";

// GET /api/brand?url=<무신사 공유 링크>  →  브랜드 정보(JSON)
// 문제 확인: 끝에 &debug=1 을 붙이면 서버가 본 내용을 보여줘요
export default async function handler(req, res) {
  const url = req.query.url;
  if (!url) return res.status(400).json({ error: "url이 필요해요" });
  try {
    if (req.query.debug) return res.status(200).json(await debug(url));
    const result = await resolve(url);
    res.setHeader("Cache-Control", "s-maxage=86400");
    res.status(200).json(result);
  } catch (e) {
    res.status(200).json({ error: e.message });
  }
}

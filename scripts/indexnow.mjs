// 배포 뒤 새로 생긴 주소를 IndexNow로 네이버·빙에 바로 알린다(구글은 IndexNow를 쓰지 않아 사이트맵으로 가져간다).
// 사용: node scripts/indexnow.mjs <배포 전 사이트맵 파일> <새 사이트맵 파일>
// 배포 전 사이트맵을 못 받았으면(첫 배포 등) 목록 페이지만 알린다. 실패해도 배포는 이미 끝났으므로 0으로 끝낸다.
import { readFile } from 'node:fs/promises';
import config from '../site.config.mjs';

const ENDPOINTS = ['https://searchadvisor.naver.com/indexnow', 'https://www.bing.com/indexnow'];
// 한 번에 보낼 수 있는 주소는 1만 개까지.
const MAX = 10000;

export function locs(xml) {
  return [...String(xml).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
}

// 새 주소 전부 + 매일 내용이 바뀌는 첫 화면·이번 주말 페이지.
export function urlsToSubmit(oldXml, newXml, siteUrl = config.siteUrl) {
  const before = new Set(locs(oldXml));
  const now = locs(newXml);
  const daily = [`${siteUrl}/`, `${siteUrl}/weekend/`].filter((u) => now.includes(u));
  const added = before.size ? now.filter((u) => !before.has(u)) : now.filter((u) => !u.includes('/events/'));
  return [...new Set([...daily, ...added])].slice(0, MAX);
}

async function main([oldFile, newFile]) {
  if (!config.indexNowKey) return console.log('[indexnow] 키가 없어 건너뜁니다.');
  const oldXml = await readFile(oldFile, 'utf8').catch(() => '');
  const newXml = await readFile(newFile, 'utf8');
  const urlList = urlsToSubmit(oldXml, newXml);
  const host = new URL(config.siteUrl).host;
  const body = JSON.stringify({ host, key: config.indexNowKey, keyLocation: `${config.siteUrl}/${config.indexNowKey}.txt`, urlList });
  for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body });
      console.log(`[indexnow] ${new URL(url).host}: ${res.status} (${urlList.length}개 주소)`);
    } catch (err) {
      console.log(`[indexnow] ${new URL(url).host}: 실패 ${err.message}`);
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main(process.argv.slice(2));

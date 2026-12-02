import { test } from 'node:test';
import assert from 'node:assert/strict';
import { translate, normalizeLang, googleTranslateUrl, LANG_CODES } from '../src/assets/lib/i18n.js';

test('언어는 한국어·영어·중국어·일본어 네 가지', () => {
  assert.deepEqual(LANG_CODES, ['ko', 'en', 'zh', 'ja']);
  assert.equal(normalizeLang('en-US'), 'en');
  assert.equal(normalizeLang('fr'), '');
});

test('한국어는 그대로, 모르는 문구(행사 이름)도 그대로', () => {
  assert.equal(translate('무료만', 'ko'), '무료만');
  assert.equal(translate('진주남강유등축제', 'en'), '진주남강유등축제');
});

test('화면 문구와 목록 제목을 번역한다', () => {
  assert.equal(translate(' 무료만', 'en'), ' Free only');
  assert.equal(translate('서울 이번 주말 축제·공연·전시', 'en'), 'Festivals, shows & exhibitions this weekend · Seoul');
  assert.equal(translate('전국 축제·공연·전시 일정', 'zh'), '全国庆典·演出·展览日程');
  assert.equal(translate('11월 강원도 축제 일정', 'ja'), '11月の江原道のお祭り日程');
  assert.equal(translate('12개 행사 · 가까운 순', 'en'), '12 events · nearest first');
  assert.equal(translate('#가을꽃 축제', 'en'), '#autumn flowers festivals');
  assert.equal(translate('10.15(목) ~ 10.18(일)', 'en'), '10.15(Thu) ~ 10.18(Sun)');
  assert.equal(translate('서울 날씨', 'ja'), 'ソウルの天気');
  assert.equal(translate('맑음 · 비 30%', 'en'), 'Clear · rain 30%');
  assert.equal(translate('금 시작', 'zh'), '周五开始');
  assert.equal(translate('서울 강남구 · 코엑스', 'en', { placePrefix: true }), 'Seoul 강남구 · 코엑스');
  assert.equal(translate('월', 'en'), '월', '요일 한 글자는 날씨 주간 예보에서만 바꾼다');
  assert.equal(translate('월', 'en', { weekday: true }), 'Mon');
});

test('구글 번역 주소', () => {
  assert.equal(googleTranslateUrl('zh', 'https://festanow.com/'), 'https://translate.google.com/translate?sl=ko&tl=zh-CN&u=https%3A%2F%2Ffestanow.com%2F');
  assert.equal(googleTranslateUrl('ko', 'https://festanow.com/'), '');
});

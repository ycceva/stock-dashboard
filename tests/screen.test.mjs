// 화면 검사(tests/screen/run.mjs)를 시험의 하나로 돌린다. 크롬이 없는 곳(깃허브)에서는 건너뛴다. 맥에서는 없으면 실패다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CHROME } from './screen/browser.js';
import { PARTS, plan, run } from './screen/run.mjs';

test('화면기획서를 못 읽으면 조용히 넘어가지 않는다', () => { assert.throws(() => plan('# 빈 글'), /못 찾음/); });
test('실제 화면: 여는 시간, 칸과 순서, 단추, 뒤로 가기, 메모, 휴대폰 너비', { skip: process.platform !== 'darwin' && !fs.existsSync(CHROME) && '크롬 없음' }, async () => {
  const bad = (await Promise.all(PARTS.map(only => run({ only })))).flatMap(r => r.bad); assert.equal(bad.length, 0, `화면 검사 불합격 ${bad.length}건\n${bad.join('\n')}`);
});

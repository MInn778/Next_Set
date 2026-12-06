import test from 'node:test';
import assert from 'node:assert/strict';
import { pick, mentioned, restByPart, focusParts, asksToday } from './ground.js';

const all = [
  { id: 1, slug: 'Barbell_Bench_Press_-_Medium_Grip', name: '벤치프레스', part: 'chest', equipment: 'barbell', level: 'beginner' },
  { id: 2, slug: 'Barbell_Squat', name: '스쿼트', part: 'legs', equipment: 'barbell', level: 'beginner' },
  { id: 11, slug: 'x', name: '덤벨 숄더 레이즈', part: 'shoulders', equipment: 'dumbbell', level: 'beginner' },
  { id: 12, slug: 'y', name: '케이블 숄더 프레스', part: 'shoulders', equipment: 'cable', level: 'beginner' },
  { id: 13, slug: 'z', name: '프런트 스쿼트', part: 'legs', equipment: 'barbell', level: 'intermediate' },
];
test('이름 일치는 띄어쓰기 무시', () => assert.equal(pick('덤벨숄더레이즈 어때', all)[0].id, 11));
test('부위+도구', () => assert.deepEqual(pick('덤벨로 어깨 운동', all).filter(e => e.part === 'shoulders').map(e => e.id), [11]));
test('긴 이름 먼저, 겹쳐 잡지 않음', () => assert.deepEqual(mentioned('프런트 스쿼트를 하세요', all).map(e => e.id), [13]));

test('오늘 추천: 오래 쉰 큰 부위부터, 기록 없는 부위가 가장 먼저', () => {
  const rows = [{ day: '2026-12-06', part: 'chest' }, { day: '2026-12-05', part: 'legs' }, { day: '2026-12-03', part: 'back' }];
  const rest = restByPart(rows, '2026-12-06');
  assert.deepEqual(focusParts(rest), ['shoulders', 'back']);
  assert.equal(rest.find(r => r.part === 'legs').days, 1);
});
test('오늘 추천이면 추천 부위 종목이 먼저, 최근 종목(벤치)은 섞지 않음', () => {
  const got = pick('오늘 뭐 할까?', all, [1], ['shoulders', 'legs']).map(e => e.id);
  assert.deepEqual(got.slice(0, 3), [11, 12, 2]);
});
test('부위를 말하면 오늘 추천이 아님', () => {
  assert.equal(asksToday('오늘 뭐 할까'), true);
  assert.equal(asksToday('오늘 가슴 운동 뭐 할까'), false);
});

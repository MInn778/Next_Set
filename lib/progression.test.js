// 개발 스펙 F3 테스트 케이스 1~7. 실행: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { nextTarget, lastSession } from './progression.js';

const ex = { target_min_reps: 8, target_max_reps: 12, weight_step: 2.5 };
const s = (...pairs) => pairs.map(([weight, reps]) => ({ weight, reps }));
const goal = sets => { const t = nextTarget(sets, ex); return t && [t.weight, t.reps]; };

test('1 기록 없음 → 목표 없음', () => assert.equal(nextTarget([], ex), null));
test('2 모두 달성 → 증량', () => assert.deepEqual(goal(s([60, 12], [60, 12], [60, 12])), [62.5, 8]));
test('3 최저 횟수 + 1', () => assert.deepEqual(goal(s([60, 12], [60, 11], [60, 10])), [60, 11]));
test('4 워밍업 제외', () => assert.deepEqual(goal(s([40, 15], [60, 12], [60, 12])), [62.5, 8]));
test('5 min보다 적어도 +1', () => assert.deepEqual(goal(s([60, 7])), [60, 8]));
test('6 max를 넘지 않음', () => assert.deepEqual(goal(s([60, 11], [60, 12])), [60, 12]));
test('7 오늘 기록은 지난 운동에서 제외', () => {
  const rows = [
    { weight: 60, reps: 12, date: '2026-12-05' },
    { weight: 60, reps: 12, date: '2026-12-05' },
    { weight: 60, reps: 12, date: '2026-12-05' },
    { weight: 62.5, reps: 8, date: '2026-12-06' },
  ];
  const last = lastSession(rows, '2026-12-06');
  assert.equal(last.date, '2026-12-05');
  assert.deepEqual(goal(last.sets), [62.5, 8]);
});

// 개발 스펙 F6 테스트 케이스 1~7
import { startWeight } from './progression.js';
const base = { target_min_reps: 8, target_max_reps: 12, weight_step: 2.5 };
const bench = { ...base, start_ratio_male: 0.62, start_ratio_female: 0.28, min_weight: 20 };
const squat = { ...base, start_ratio_male: 0.83, start_ratio_female: 0.48, min_weight: 20 };
const lat = { ...base, start_ratio_male: 0.52, start_ratio_female: 0.32, min_weight: 0 };
const curl = { ...base, start_ratio_male: null, start_ratio_female: null, min_weight: 0 };
const man70 = { sex: 'male', weight_kg: 70 }, woman60 = { sex: 'female', weight_kg: 60 };
const sw = (p, ex) => { const t = startWeight(p, ex); return t && [t.weight, t.reps]; };

test('F6-1 남 70 벤치 → 27.5×12', () => assert.deepEqual(sw(man70, bench), [27.5, 12]));
test('F6-2 남 70 스쿼트 → 37.5×12', () => assert.deepEqual(sw(man70, squat), [37.5, 12]));
test('F6-3 여 60 벤치 → 빈 봉 20×12', () => assert.deepEqual(sw(woman60, bench), [20, 12]));
test('F6-4 여 60 랫풀다운 → 10×12', () => assert.deepEqual(sw(woman60, lat), [10, 12]));
test('F6-5 프로필 없음 → 없음', () => assert.equal(startWeight(null, bench), null));
test('F6-6 기준표 없는 종목 → 없음', () => assert.equal(startWeight(man70, curl), null));
// F6-7(기록이 있으면 F3 우선)은 API 단계라 로컬 API 검증에서 확인

test('F3 맨몸(step 0)은 무게를 올리지 않고 횟수만 max까지', () => {
  const body = { target_min_reps: 8, target_max_reps: 20, weight_step: 0 };
  assert.deepEqual([nextTarget(s([0, 15]), body).weight, nextTarget(s([0, 15]), body).reps], [0, 16]);
  assert.deepEqual([nextTarget(s([0, 20], [0, 20]), body).weight, nextTarget(s([0, 20], [0, 20]), body).reps], [0, 20]);
});

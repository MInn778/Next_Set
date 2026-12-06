// F3 다음 목표 제안 — 스펙의 계산 규칙(더블 프로그레션)을 그대로 옮긴 순수 함수.

// 한국 시간 기준 YYYY-MM-DD
export const todayKST = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

// rows: [{ weight, reps, date }] → 오늘 이전 가장 최근 날짜의 세트들 (없으면 null)
export function lastSession(rows, today) {
  const past = rows.filter(r => r.date < today);
  if (!past.length) return null;
  const date = past.map(r => r.date).sort().at(-1);
  return { date, sets: past.filter(r => r.date === date).map(({ weight, reps }) => ({ weight, reps })) };
}

// sets: 지난 운동 세트, ex: 종목 설정 → { weight, reps, reason } (지난 운동 없으면 null)
export function nextTarget(sets, ex) {
  if (!sets?.length) return null;
  const { target_min_reps: min, target_max_reps: max, weight_step: step } = ex;
  const w = Math.max(...sets.map(s => s.weight));
  const work = sets.filter(s => s.weight === w); // 가벼운 세트는 워밍업으로 보고 제외
  if (step > 0 && work.every(s => s.reps >= max)) {
    return { weight: w + step, reps: min, reason: `지난번 모든 세트에서 ${max}회를 채워 ${step}kg 올렸어요` };
  }
  const reps = Math.min(Math.min(...work.map(s => s.reps)) + 1, max);
  return { weight: w, reps, reason: `같은 무게로 ${reps}회에 도전해요` };
}

// F6 시작 무게 — 체중 × 초보 비율 × 0.65 를 2.5kg 단위로 내리고, 최소 무게(빈 봉 20kg) 아래로는 안 내려감.
// 0.65: 12회 반복 가능한 무게 ≈ 1RM의 65~70%. 초보 안전을 위해 낮은 쪽 (조정 손잡이)
export const START_FACTOR = 0.65;

export function startWeight(profile, ex) {
  const ratio = profile?.sex === 'female' ? ex.start_ratio_female : ex.start_ratio_male;
  if (!profile?.weight_kg || !profile?.sex || ratio == null) return null;
  // 1e-9: 12.5처럼 딱 떨어지는 값이 부동소수점 오차로 한 단계 내려가는 것 방지
  const raw = Math.floor((profile.weight_kg * ratio * START_FACTOR) / 2.5 + 1e-9) * 2.5;
  const weight = Math.max(raw, ex.min_weight ?? 0);
  return {
    weight,
    reps: ex.target_max_reps,
    reason: `체중 ${profile.weight_kg}kg 기준 초보 시작 무게예요. 편하게 ${ex.target_max_reps}회 해 보세요`,
  };
}

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  username      VARCHAR(20) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS exercises (
  id              SERIAL PRIMARY KEY,
  name            VARCHAR(50) UNIQUE NOT NULL,
  target_min_reps INT NOT NULL DEFAULT 8,
  target_max_reps INT NOT NULL DEFAULT 12,
  weight_step     NUMERIC(4,1) NOT NULL DEFAULT 2.5
);

CREATE TABLE IF NOT EXISTS sets (
  id           SERIAL PRIMARY KEY,
  user_id      INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exercise_id  INT NOT NULL REFERENCES exercises(id),
  weight       NUMERIC(5,1) NOT NULL CHECK (weight >= 0 AND weight <= 500),
  reps         INT NOT NULL CHECK (reps BETWEEN 1 AND 100),
  performed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sets_user_exercise_time ON sets (user_id, exercise_id, performed_at DESC);

INSERT INTO exercises (name) VALUES
  ('벤치프레스'), ('스쿼트'), ('데드리프트'), ('오버헤드프레스'), ('바벨로우'),
  ('랫풀다운'), ('레그프레스'), ('덤벨숄더프레스'), ('덤벨컬'), ('케이블푸시다운')
ON CONFLICT (name) DO NOTHING;

-- F6 프로필·시작 무게
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS height_cm NUMERIC(4,1) CHECK (height_cm BETWEEN 100 AND 250),
  ADD COLUMN IF NOT EXISTS weight_kg NUMERIC(4,1) CHECK (weight_kg BETWEEN 30 AND 250),
  ADD COLUMN IF NOT EXISTS sex       TEXT CHECK (sex IN ('male', 'female')),
  ADD COLUMN IF NOT EXISTS goal      TEXT CHECK (goal IN ('strength', 'muscle', 'fat_loss'));

ALTER TABLE exercises
  ADD COLUMN IF NOT EXISTS start_ratio_male   NUMERIC(3,2),
  ADD COLUMN IF NOT EXISTS start_ratio_female NUMERIC(3,2),
  ADD COLUMN IF NOT EXISTS min_weight         NUMERIC(4,1) NOT NULL DEFAULT 0;

-- FitnessVolt Strength Standards (CC BY 4.0) Beginner 1RM ÷ 체중, 남 68kg·여 59kg 행 기준
UPDATE exercises e SET start_ratio_male = v.m, start_ratio_female = v.f, min_weight = v.min
FROM (VALUES ('벤치프레스', 0.62, 0.28, 20), ('스쿼트', 0.83, 0.48, 20), ('데드리프트', 1.03, 0.62, 20),
             ('오버헤드프레스', 0.38, 0.20, 20), ('랫풀다운', 0.52, 0.32, 0)) AS v(name, m, f, min)
WHERE e.name = v.name;

-- F8 종목 확장·동작 보기 (데이터: db/exercises-ko.json ← free-exercise-db, Unlicense)
ALTER TABLE exercises
  ADD COLUMN IF NOT EXISTS slug              TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS name_en           TEXT,
  ADD COLUMN IF NOT EXISTS part              TEXT CHECK (part IN ('chest','back','shoulders','arms','legs','abs')),
  ADD COLUMN IF NOT EXISTS primary_muscles   TEXT[],
  ADD COLUMN IF NOT EXISTS secondary_muscles TEXT[],
  ADD COLUMN IF NOT EXISTS equipment         TEXT,
  ADD COLUMN IF NOT EXISTS level             TEXT CHECK (level IN ('beginner','intermediate')),
  ADD COLUMN IF NOT EXISTS instructions      TEXT[],
  ADD COLUMN IF NOT EXISTS images            TEXT[];
ALTER TABLE exercises ALTER COLUMN name TYPE VARCHAR(120); -- F8: 겹치는 이름에 영어 이름을 붙이면 50자를 넘는다

-- 날짜별 운동 노트: 하루 하나 (제목·내용·특이사항). 챗봇 근거로도 쓴다
CREATE TABLE IF NOT EXISTS day_notes (
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day     DATE NOT NULL,
  title   VARCHAR(50) NOT NULL DEFAULT '',
  body    VARCHAR(1000) NOT NULL DEFAULT '',
  remark  VARCHAR(300) NOT NULL DEFAULT '',
  PRIMARY KEY (user_id, day)
);

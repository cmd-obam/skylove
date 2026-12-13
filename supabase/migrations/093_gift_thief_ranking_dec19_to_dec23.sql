-- Ranking counts from 19 December 2026 through 23 December, Asia/Seoul.
-- Gift boxes stay worth 5 points. Runs outside that window stay stored and off the board.

ALTER TABLE public.gift_thief_runs
  ADD COLUMN IF NOT EXISTS gifts integer NOT NULL DEFAULT 0;

DO $$
DECLARE
  constraint_name text;
BEGIN
  SELECT con.conname
  INTO constraint_name
  FROM pg_constraint AS con
  JOIN pg_class AS rel ON rel.oid = con.conrelid
  JOIN pg_namespace AS nsp ON nsp.oid = rel.relnamespace
  WHERE nsp.nspname = 'public'
    AND rel.relname = 'gift_thief_runs'
    AND con.contype = 'c'
    AND pg_get_constraintdef(con.oid) LIKE '%distance_m + coins%'
    AND pg_get_constraintdef(con.oid) NOT LIKE '%gifts%';

  IF constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.gift_thief_runs DROP CONSTRAINT %I', constraint_name);
  END IF;
END $$;

ALTER TABLE public.gift_thief_runs
  DROP CONSTRAINT IF EXISTS gift_thief_runs_gifts_check;

ALTER TABLE public.gift_thief_runs
  ADD CONSTRAINT gift_thief_runs_gifts_check
  CHECK (gifts >= 0 AND gifts <= 1000000);

ALTER TABLE public.gift_thief_runs
  DROP CONSTRAINT IF EXISTS gift_thief_runs_total_score_check;

ALTER TABLE public.gift_thief_runs
  ADD CONSTRAINT gift_thief_runs_total_score_check
  CHECK (total_score >= 0 AND total_score = distance_m + coins + gifts * 5);

CREATE OR REPLACE FUNCTION public.gift_thief_best_runs()
RETURNS TABLE (
  id uuid,
  user_id uuid,
  distance_m integer,
  coins integer,
  total_score integer,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT ON (runs.user_id)
    runs.id,
    runs.user_id,
    runs.distance_m,
    runs.coins,
    runs.total_score,
    runs.created_at
  FROM public.gift_thief_runs AS runs
  WHERE (timezone('Asia/Seoul', runs.created_at))::date >= DATE '2026-12-19'
    AND (timezone('Asia/Seoul', runs.created_at))::date < DATE '2026-12-24'
  ORDER BY
    runs.user_id,
    runs.total_score DESC,
    runs.distance_m DESC,
    runs.coins DESC,
    runs.created_at ASC;
$$;

REVOKE ALL ON FUNCTION public.gift_thief_best_runs() FROM PUBLIC, anon, authenticated;

DROP FUNCTION IF EXISTS public.submit_gift_thief_run(uuid, integer, integer);
DROP FUNCTION IF EXISTS public.submit_gift_thief_run(uuid, integer, integer, integer);

CREATE FUNCTION public.submit_gift_thief_run(
  p_run_id uuid,
  p_distance integer,
  p_coins integer,
  p_gifts integer
)
RETURNS TABLE (
  run_id uuid,
  distance_m integer,
  coins integer,
  total_score integer,
  rank bigint,
  inserted boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_distance integer;
  v_coins integer;
  v_gifts integer;
  v_total integer;
  v_owner uuid;
  v_rank bigint;
  v_inserted boolean := false;
  v_seoul_day date;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'authentication required';
  END IF;

  IF p_run_id IS NULL
    OR p_distance IS NULL
    OR p_coins IS NULL
    OR p_gifts IS NULL
    OR p_distance < 0
    OR p_coins < 0
    OR p_gifts < 0
    OR p_distance > 1000000
    OR p_coins > 1000000
    OR p_gifts > 1000000 THEN
    RAISE EXCEPTION 'invalid score';
  END IF;

  v_seoul_day := (timezone('Asia/Seoul', now()))::date;
  IF v_seoul_day < DATE '2026-12-19' OR v_seoul_day >= DATE '2026-12-24' THEN
    RAISE EXCEPTION 'ranking not open';
  END IF;

  v_distance := p_distance;
  v_coins := p_coins;
  v_gifts := p_gifts;
  v_total := v_distance + v_coins + v_gifts * 5;

  BEGIN
    INSERT INTO public.gift_thief_runs (id, user_id, distance_m, coins, gifts, total_score)
    VALUES (p_run_id, v_uid, v_distance, v_coins, v_gifts, v_total);
    v_inserted := true;
  EXCEPTION
    WHEN unique_violation THEN
      SELECT runs.user_id, runs.distance_m, runs.coins, runs.gifts, runs.total_score
      INTO v_owner, v_distance, v_coins, v_gifts, v_total
      FROM public.gift_thief_runs AS runs
      WHERE runs.id = p_run_id;

      IF v_owner IS DISTINCT FROM v_uid THEN
        RAISE EXCEPTION 'invalid score';
      END IF;
  END;

  SELECT placed.rank
  INTO v_rank
  FROM (
    SELECT
      best.user_id,
      row_number() OVER (
        ORDER BY best.total_score DESC, best.distance_m DESC, best.coins DESC, best.created_at ASC
      ) AS rank
    FROM public.gift_thief_best_runs() AS best
  ) AS placed
  WHERE placed.user_id = v_uid;

  RETURN QUERY
  SELECT p_run_id, v_distance, v_coins, v_total, v_rank, v_inserted;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_gift_thief_run(uuid, integer, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_gift_thief_run(uuid, integer, integer, integer) TO authenticated;

NOTIFY pgrst, 'reload schema';

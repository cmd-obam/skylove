-- Test plays before 14 December 2026 00:00 Asia/Seoul are not ranking rows.
-- Scores from 14 December through 25 December are the official board.
-- Each player still appears once, using their best score inside that window.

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
  WHERE (timezone('Asia/Seoul', runs.created_at))::date >= DATE '2026-12-14'
    AND (timezone('Asia/Seoul', runs.created_at))::date < DATE '2026-12-26'
  ORDER BY
    runs.user_id,
    runs.total_score DESC,
    runs.distance_m DESC,
    runs.coins DESC,
    runs.created_at ASC;
$$;

REVOKE ALL ON FUNCTION public.gift_thief_best_runs() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.submit_gift_thief_run(
  p_run_id uuid,
  p_distance integer,
  p_coins integer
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
    OR p_distance < 0
    OR p_coins < 0
    OR p_distance > 1000000
    OR p_coins > 1000000 THEN
    RAISE EXCEPTION 'invalid score';
  END IF;

  v_seoul_day := (timezone('Asia/Seoul', now()))::date;
  IF v_seoul_day < DATE '2026-12-14' OR v_seoul_day >= DATE '2026-12-26' THEN
    RAISE EXCEPTION 'ranking not open';
  END IF;

  v_distance := p_distance;
  v_coins := p_coins;
  v_total := v_distance + v_coins;

  BEGIN
    INSERT INTO public.gift_thief_runs (id, user_id, distance_m, coins, total_score)
    VALUES (p_run_id, v_uid, v_distance, v_coins, v_total);
    v_inserted := true;
  EXCEPTION
    WHEN unique_violation THEN
      SELECT runs.user_id, runs.distance_m, runs.coins, runs.total_score
      INTO v_owner, v_distance, v_coins, v_total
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

REVOKE ALL ON FUNCTION public.submit_gift_thief_run(uuid, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_gift_thief_run(uuid, integer, integer) TO authenticated;

DROP FUNCTION IF EXISTS public.get_gift_thief_ranking(integer);

CREATE FUNCTION public.get_gift_thief_ranking(limit_count integer DEFAULT 50)
RETURNS TABLE (
  rank bigint,
  run_id uuid,
  user_id uuid,
  display_name text,
  distance_m integer,
  coins integer,
  total_score integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    placed.rank,
    placed.id,
    placed.user_id,
    placed.display_name,
    placed.distance_m,
    placed.coins,
    placed.total_score
  FROM (
    SELECT
      best.id,
      best.user_id,
      best.distance_m,
      best.coins,
      best.total_score,
      best.created_at,
      row_number() OVER (
        ORDER BY best.total_score DESC, best.distance_m DESC, best.coins DESC, best.created_at ASC
      ) AS rank,
      CASE
        WHEN prof.nickname_enabled IS TRUE
          AND prof.nickname IS NOT NULL
          AND btrim(prof.nickname) <> ''
          THEN btrim(prof.nickname)
        WHEN prof.name IS NOT NULL AND btrim(prof.name) <> ''
          THEN btrim(prof.name)
        ELSE '회원'
      END AS display_name
    FROM public.gift_thief_best_runs() AS best
    LEFT JOIN public.profiles AS prof ON prof.user_id = best.user_id
  ) AS placed
  ORDER BY placed.total_score DESC, placed.distance_m DESC, placed.coins DESC, placed.created_at ASC
  LIMIT GREATEST(1, LEAST(COALESCE(limit_count, 50), 100));
$$;

REVOKE ALL ON FUNCTION public.get_gift_thief_ranking(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_gift_thief_ranking(integer) TO authenticated;

NOTIFY pgrst, 'reload schema';

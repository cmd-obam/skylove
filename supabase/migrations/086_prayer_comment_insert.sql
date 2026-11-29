-- 댓글은 계정당 여러 개 남긴다.
-- 새로 단 댓글은 수정됨으로 보이지 않고, 다시 쓰면 기존 댓글을 바꾸지 않고 댓글이 하나 더 생긴다.

CREATE TABLE IF NOT EXISTS public.prayer_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prayer_id uuid NOT NULL REFERENCES public.prayer_requests (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at timestamptz,
  CONSTRAINT prayer_comments_message_len
    CHECK (char_length(btrim(message)) BETWEEN 1 AND 500)
);

CREATE INDEX IF NOT EXISTS prayer_comments_prayer_id_idx
  ON public.prayer_comments (prayer_id, created_at DESC);

ALTER TABLE public.prayer_comments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.prayer_comments FROM PUBLIC, anon, authenticated;

ALTER TABLE public.prayer_comments
  ADD COLUMN IF NOT EXISTS edited_at timestamptz;

ALTER TABLE public.prayer_comments ALTER COLUMN edited_at DROP DEFAULT;

ALTER TABLE public.prayer_participants
  ADD COLUMN IF NOT EXISTS message text;

ALTER TABLE public.prayer_participants
  ADD COLUMN IF NOT EXISTS edited_at timestamptz;

INSERT INTO public.prayer_comments (prayer_id, user_id, message, created_at, edited_at)
SELECT pp.prayer_id, pp.user_id, left(btrim(pp.message), 500), pp.created_at, NULL
FROM public.prayer_participants AS pp
WHERE pp.message IS NOT NULL
  AND btrim(pp.message) <> ''
  AND NOT EXISTS (
    SELECT 1
    FROM public.prayer_comments AS existing
    WHERE existing.prayer_id = pp.prayer_id
      AND existing.user_id = pp.user_id
      AND existing.message = left(btrim(pp.message), 500)
      AND existing.created_at = pp.created_at
  );

UPDATE public.prayer_participants
SET message = NULL,
    edited_at = NULL
WHERE message IS NOT NULL;

DROP FUNCTION IF EXISTS public.list_prayer_participants(uuid);

CREATE FUNCTION public.list_prayer_participants(p_id uuid)
RETURNS TABLE (
  id uuid,
  user_id uuid,
  display_name text,
  created_at timestamptz,
  updated_at timestamptz,
  message text,
  is_mine boolean,
  is_edited boolean,
  staff_label text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
  v_category text;
  v_visibility text;
BEGIN
  IF public.effective_user_id() IS NULL THEN
    RAISE EXCEPTION '로그인이 필요합니다.';
  END IF;

  SELECT prayer_requests.user_id, prayer_requests.category, prayer_requests.visibility
  INTO v_owner, v_category, v_visibility
  FROM public.prayer_requests
  WHERE prayer_requests.id = p_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '기도 제목을 찾을 수 없거나 볼 수 없습니다.';
  END IF;

  IF NOT public.can_read_prayer(v_owner, v_visibility) THEN
    RAISE EXCEPTION '기도 제목을 찾을 수 없거나 볼 수 없습니다.';
  END IF;

  IF v_category NOT IN ('intercession', 'personal', 'family', 'health', 'church', 'mission', 'other', 'spirit', 'identity', 'path')
    AND NOT public.is_prayer_super_admin() THEN
    RAISE EXCEPTION '권한이 없습니다.';
  END IF;

  RETURN QUERY
  SELECT
    c.id,
    c.user_id,
    public.prayer_author_label(c.user_id, false) AS display_name,
    c.created_at,
    c.edited_at AS updated_at,
    c.message,
    (
      c.user_id = public.effective_user_id()
      OR public.resolve_primary_user_id(c.user_id) = public.effective_user_id()
    ) AS is_mine,
    (c.edited_at IS NOT NULL) AS is_edited,
    (
      SELECT CASE lower(trim(prof.role))
        WHEN 'super_admin' THEN '관리자'
        WHEN 'admin' THEN '관리자'
        WHEN 'senior_pastor' THEN '담임목사'
        ELSE NULL
      END
      FROM public.profiles AS prof
      WHERE prof.user_id = public.resolve_primary_user_id(c.user_id)
      LIMIT 1
    ) AS staff_label
  FROM public.prayer_comments AS c
  WHERE c.prayer_id = p_id
  ORDER BY c.created_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_prayer_participation(p_id uuid, p_message text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := public.effective_user_id();
  v_owner uuid;
  v_visibility text;
  v_category text;
  v_status text;
  v_message text := btrim(coalesce(p_message, ''));
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION '로그인이 필요합니다.';
  END IF;

  IF char_length(v_message) < 1 OR char_length(v_message) > 500 THEN
    RAISE EXCEPTION '1자 이상 500자 이하로 적어 주세요.';
  END IF;

  SELECT prayer_requests.user_id, prayer_requests.visibility, prayer_requests.category, prayer_requests.status
  INTO v_owner, v_visibility, v_category, v_status
  FROM public.prayer_requests
  WHERE prayer_requests.id = p_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '기도 제목을 찾을 수 없거나 볼 수 없습니다.';
  END IF;

  IF NOT public.can_read_prayer(v_owner, v_visibility) THEN
    RAISE EXCEPTION '기도 제목을 찾을 수 없거나 볼 수 없습니다.';
  END IF;

  IF v_category NOT IN ('intercession', 'personal', 'family', 'health', 'church', 'mission', 'other', 'spirit', 'identity', 'path') THEN
    RAISE EXCEPTION '이 기도 글에는 남길 수 없습니다.';
  END IF;

  IF v_status IS DISTINCT FROM 'praying' THEN
    RAISE EXCEPTION '응답이 완료된 기도에는 남길 수 없습니다.';
  END IF;

  INSERT INTO public.prayer_comments (prayer_id, user_id, message, edited_at)
  VALUES (p_id, v_actor, v_message, NULL);
END;
$$;

CREATE OR REPLACE FUNCTION public.update_prayer_comment(p_comment_id uuid, p_message text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := public.effective_user_id();
  v_row public.prayer_comments%ROWTYPE;
  v_owner uuid;
  v_visibility text;
  v_status text;
  v_message text := btrim(coalesce(p_message, ''));
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION '로그인이 필요합니다.';
  END IF;

  IF char_length(v_message) < 1 OR char_length(v_message) > 500 THEN
    RAISE EXCEPTION '1자 이상 500자 이하로 적어 주세요.';
  END IF;

  SELECT *
  INTO v_row
  FROM public.prayer_comments
  WHERE prayer_comments.id = p_comment_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '댓글을 찾을 수 없습니다.';
  END IF;

  IF v_row.user_id IS DISTINCT FROM v_actor
    AND public.resolve_primary_user_id(v_row.user_id) IS DISTINCT FROM v_actor THEN
    RAISE EXCEPTION '본인이 남긴 댓글만 수정할 수 있습니다.';
  END IF;

  SELECT prayer_requests.user_id, prayer_requests.visibility, prayer_requests.status
  INTO v_owner, v_visibility, v_status
  FROM public.prayer_requests
  WHERE prayer_requests.id = v_row.prayer_id;

  IF NOT FOUND OR NOT public.can_read_prayer(v_owner, v_visibility) THEN
    RAISE EXCEPTION '기도 제목을 찾을 수 없거나 볼 수 없습니다.';
  END IF;

  IF v_status IS DISTINCT FROM 'praying' THEN
    RAISE EXCEPTION '응답이 완료된 기도에는 남길 수 없습니다.';
  END IF;

  IF btrim(v_row.message) IS NOT DISTINCT FROM v_message THEN
    RETURN;
  END IF;

  UPDATE public.prayer_comments
  SET message = v_message,
      edited_at = now()
  WHERE id = p_comment_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_prayer_comment(p_comment_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := public.effective_user_id();
  v_row public.prayer_comments%ROWTYPE;
  v_owner uuid;
  v_visibility text;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION '로그인이 필요합니다.';
  END IF;

  SELECT *
  INTO v_row
  FROM public.prayer_comments
  WHERE prayer_comments.id = p_comment_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '댓글을 찾을 수 없습니다.';
  END IF;

  IF v_row.user_id IS DISTINCT FROM v_actor
    AND public.resolve_primary_user_id(v_row.user_id) IS DISTINCT FROM v_actor
    AND NOT public.is_prayer_super_admin() THEN
    RAISE EXCEPTION '본인이 남긴 댓글만 삭제할 수 있습니다.';
  END IF;

  SELECT prayer_requests.user_id, prayer_requests.visibility
  INTO v_owner, v_visibility
  FROM public.prayer_requests
  WHERE prayer_requests.id = v_row.prayer_id;

  IF NOT FOUND OR NOT public.can_read_prayer(v_owner, v_visibility) THEN
    RAISE EXCEPTION '기도 제목을 찾을 수 없거나 볼 수 없습니다.';
  END IF;

  DELETE FROM public.prayer_comments
  WHERE id = p_comment_id;
END;
$$;

REVOKE ALL ON FUNCTION public.update_prayer_comment(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_prayer_comment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_prayer_participants(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_prayer_participation(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_prayer_comment(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_prayer_comment(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';

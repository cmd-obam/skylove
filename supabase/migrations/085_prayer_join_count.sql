-- 함께 기도하기는 계정당 한 번만 저장되고, 새로고침 뒤에도 인원수에 남는다.

ALTER TABLE public.prayer_participants
  ADD COLUMN IF NOT EXISTS prayed boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.list_prayer_requests(
  p_category text DEFAULT NULL,
  p_status text DEFAULT NULL,
  p_visibility text DEFAULT NULL,
  p_query text DEFAULT NULL,
  p_with_participants boolean DEFAULT NULL,
  p_limit integer DEFAULT 30,
  p_offset integer DEFAULT 0,
  p_id uuid DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  category text,
  title text,
  content text,
  is_anonymous boolean,
  visibility text,
  status text,
  created_at timestamptz,
  updated_at timestamptz,
  participant_count bigint,
  viewer_participating boolean,
  author_label text,
  author_user_id uuid,
  is_owner boolean,
  can_edit boolean,
  can_delete boolean,
  can_change_status boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    r.id,
    r.category,
    r.title,
    r.content,
    r.is_anonymous,
    r.visibility,
    r.status,
    r.created_at,
    r.updated_at,
    (
      SELECT count(DISTINCT public.resolve_primary_user_id(pp.user_id))::bigint
      FROM public.prayer_participants AS pp
      WHERE pp.prayer_id = r.id
        AND pp.prayed
    ) AS participant_count,
    EXISTS (
      SELECT 1
      FROM public.prayer_participants AS pp
      WHERE pp.prayer_id = r.id
        AND pp.prayed
        AND public.resolve_primary_user_id(pp.user_id) = public.effective_user_id()
    ) AS viewer_participating,
    CASE
      WHEN r.is_anonymous THEN public.prayer_author_label(r.user_id, true)
      ELSE coalesce(nullif(btrim(r.writer_name), ''), public.prayer_author_label(r.user_id, false))
    END AS author_label,
    CASE
      WHEN public.is_prayer_super_admin() THEN r.user_id
      ELSE NULL
    END AS author_user_id,
    (r.user_id = public.effective_user_id()) AS is_owner,
    (
      public.is_prayer_super_admin()
      OR r.user_id = public.effective_user_id()
    ) AS can_edit,
    public.is_prayer_super_admin() AS can_delete,
    (
      public.is_prayer_super_admin()
      OR public.can_view_private_prayers()
      OR r.user_id = public.effective_user_id()
    ) AS can_change_status
  FROM public.prayer_requests AS r
  WHERE auth.uid() IS NOT NULL
    AND r.deleted_at IS NULL
    AND public.can_read_prayer(r.user_id, r.visibility)
    AND (p_id IS NULL OR r.id = p_id)
    AND (
      p_category IS NULL
      OR btrim(p_category) = ''
      OR lower(btrim(p_category)) = 'all'
      OR (
        lower(btrim(p_category)) = 'personal'
        AND r.category IN ('personal', 'family', 'health', 'church', 'mission', 'other', 'spirit', 'identity', 'path')
      )
      OR (
        lower(btrim(p_category)) <> 'personal'
        AND r.category = lower(btrim(p_category))
      )
    )
    AND (
      p_status IS NULL
      OR btrim(p_status) = ''
      OR lower(btrim(p_status)) = 'all'
      OR r.status = lower(btrim(p_status))
    )
    AND (
      p_visibility IS NULL
      OR btrim(p_visibility) = ''
      OR lower(btrim(p_visibility)) = 'all'
      OR (
        lower(btrim(p_visibility)) = 'public'
        AND r.visibility = 'public'
      )
      OR (
        lower(btrim(p_visibility)) = 'private'
        AND r.visibility = 'private'
        AND public.can_read_prayer(r.user_id, r.visibility)
      )
    )
    AND (
      NULLIF(btrim(coalesce(p_query, '')), '') IS NULL
      OR r.title ILIKE '%' || replace(replace(replace(left(btrim(p_query), 80), E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' ESCAPE E'\\'
      OR r.content ILIKE '%' || replace(replace(replace(left(btrim(p_query), 80), E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' ESCAPE E'\\'
    )
    AND (
      NOT coalesce(p_with_participants, false)
      OR EXISTS (
        SELECT 1
        FROM public.prayer_participants AS pp
        WHERE pp.prayer_id = r.id
      )
    )
  ORDER BY r.created_at DESC
  LIMIT LEAST(GREATEST(coalesce(p_limit, 30), 1), 100)
  OFFSET GREATEST(coalesce(p_offset, 0), 0);
$$;

CREATE OR REPLACE FUNCTION public.toggle_prayer_participation(p_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := public.effective_user_id();
  v_owner uuid;
  v_visibility text;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION '로그인이 필요합니다.';
  END IF;

  SELECT prayer_requests.user_id, prayer_requests.visibility
  INTO v_owner, v_visibility
  FROM public.prayer_requests
  WHERE prayer_requests.id = p_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '기도 제목을 찾을 수 없거나 볼 수 없습니다.';
  END IF;

  IF NOT public.can_read_prayer(v_owner, v_visibility) THEN
    RAISE EXCEPTION '기도 제목을 찾을 수 없거나 볼 수 없습니다.';
  END IF;

  UPDATE public.prayer_participants
  SET prayed = true,
      updated_at = now()
  WHERE prayer_id = p_id
    AND public.resolve_primary_user_id(user_id) = v_actor;

  IF FOUND THEN
    RETURN true;
  END IF;

  BEGIN
    INSERT INTO public.prayer_participants (prayer_id, user_id, prayed)
    VALUES (p_id, v_actor, true);
  EXCEPTION
    WHEN unique_violation THEN
      UPDATE public.prayer_participants
      SET prayed = true,
          updated_at = now()
      WHERE prayer_id = p_id
        AND user_id = v_actor;
  END;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.toggle_prayer_participation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_prayer_requests(text, text, text, text, boolean, integer, integer, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_prayer_participation(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';

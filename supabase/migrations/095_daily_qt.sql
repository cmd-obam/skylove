-- ============================================================
-- 일일 큐티 (Daily QT)
-- Supabase SQL Editor에서 이 파일 전체를 한 번 실행하세요.
--
-- 현재 접근 모드: review (최고관리자만)
-- 정식 공개 시 daily_qt_settings.access_mode 를 'public' 으로 바꿉니다.
-- 클라이언트 설정만으로는 서버 권한을 우회할 수 없습니다.
--
-- 기존 board_posts, 중보기도, 이벤트 테이블과 데이터는 변경하지 않습니다.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.daily_qt_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  access_mode text NOT NULL DEFAULT 'review',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT daily_qt_settings_access_mode_check
    CHECK (access_mode IN ('review', 'public'))
);

INSERT INTO public.daily_qt_settings (id, access_mode)
VALUES (1, 'review')
ON CONFLICT (id) DO NOTHING;

COMMENT ON TABLE public.daily_qt_settings IS
  '일일 큐티 접근 모드. review = 최고관리자만, public = 정식 공개 권한.';

CREATE TABLE IF NOT EXISTS public.daily_qt_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  content text NOT NULL DEFAULT '',
  thumbnail_path text,
  content_image_paths text[] NOT NULL DEFAULT '{}',
  qt_date date NOT NULL,
  author_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  author_name text NOT NULL DEFAULT '회원',
  status text NOT NULL DEFAULT 'draft',
  published_at timestamptz,
  view_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT daily_qt_posts_title_len
    CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
  CONSTRAINT daily_qt_posts_status_check
    CHECK (status IN ('draft', 'scheduled', 'published')),
  CONSTRAINT daily_qt_posts_view_count_check
    CHECK (view_count >= 0)
);

CREATE TABLE IF NOT EXISTS public.daily_qt_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES public.daily_qt_posts (id) ON DELETE CASCADE,
  participation_date date NOT NULL,
  participated_at timestamptz NOT NULL DEFAULT now(),
  name_visible boolean NOT NULL DEFAULT true,
  CONSTRAINT daily_qt_participants_user_date_unique UNIQUE (user_id, participation_date)
);

CREATE INDEX IF NOT EXISTS daily_qt_posts_qt_date_idx
  ON public.daily_qt_posts (qt_date DESC, published_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS daily_qt_posts_published_idx
  ON public.daily_qt_posts (status, published_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS daily_qt_posts_scheduled_due_idx
  ON public.daily_qt_posts (published_at)
  WHERE status = 'scheduled' AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS daily_qt_participants_date_idx
  ON public.daily_qt_participants (participation_date, participated_at DESC);

COMMENT ON TABLE public.daily_qt_posts IS
  '일일 큐티 게시글. 기존 board_posts 와 분리하여 비공개 권한을 유지한다.';
COMMENT ON TABLE public.daily_qt_participants IS
  '일일 큐티 상세 열람 참여 기록. 묵상 완료와 구분한다. user_id + participation_date 하루 1회.';
COMMENT ON COLUMN public.daily_qt_participants.name_visible IS
  '명단 공개 동의. 공개 모드에서는 동의한 회원만 이름을 노출한다.';

CREATE OR REPLACE FUNCTION public.daily_qt_access_mode()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(
    (SELECT access_mode FROM public.daily_qt_settings WHERE id = 1),
    'review'
  );
$$;

CREATE OR REPLACE FUNCTION public.daily_qt_can_manage()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN public.daily_qt_access_mode() = 'public' THEN
      public.is_super_admin()
      OR EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE user_id = auth.uid()
          AND lower(trim(role)) = 'senior_pastor'
      )
      OR public.is_pastor_story_designated_writer()
    ELSE public.is_super_admin()
  END;
$$;

CREATE OR REPLACE FUNCTION public.daily_qt_can_read()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN public.daily_qt_access_mode() = 'public' THEN true
    ELSE public.is_super_admin()
  END;
$$;

CREATE OR REPLACE FUNCTION public.daily_qt_can_participate()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN public.daily_qt_access_mode() = 'public' THEN auth.uid() IS NOT NULL
    ELSE public.is_super_admin()
  END;
$$;

CREATE OR REPLACE FUNCTION public.daily_qt_post_is_visible(p_status text, p_published_at timestamptz, p_deleted_at timestamptz)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT
    p_deleted_at IS NULL
    AND (
      (p_status = 'published' AND (p_published_at IS NULL OR p_published_at <= now()))
      OR (p_status = 'scheduled' AND p_published_at IS NOT NULL AND p_published_at <= now())
    );
$$;

CREATE OR REPLACE FUNCTION public.daily_qt_display_name(p_user_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(
    (
      SELECT CASE
        WHEN prof.nickname_enabled IS TRUE
          AND prof.nickname IS NOT NULL
          AND btrim(prof.nickname) <> ''
          THEN btrim(prof.nickname)
        ELSE coalesce(nullif(btrim(prof.name), ''), '회원')
      END
      FROM public.profiles AS prof
      WHERE prof.user_id = p_user_id
      LIMIT 1
    ),
    '회원'
  );
$$;

CREATE OR REPLACE FUNCTION public.daily_qt_role_label(p_user_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE lower(trim(coalesce(
    (SELECT role FROM public.profiles WHERE user_id = p_user_id LIMIT 1),
    'member'
  )))
    WHEN 'super_admin' THEN '최고관리자'
    WHEN 'admin' THEN '관리자'
    WHEN 'senior_pastor' THEN '담임목사'
    WHEN 'manager' THEN '매니저'
    ELSE '일반회원'
  END;
$$;

REVOKE ALL ON FUNCTION public.daily_qt_access_mode() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.daily_qt_can_manage() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.daily_qt_can_read() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.daily_qt_can_participate() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.daily_qt_display_name(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.daily_qt_role_label(uuid) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.daily_qt_can_manage() TO authenticated;
GRANT EXECUTE ON FUNCTION public.daily_qt_can_read() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.daily_qt_posts_before_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF auth.uid() IS NULL OR NOT public.daily_qt_can_manage() THEN
      RAISE EXCEPTION '권한이 없습니다.';
    END IF;

    NEW.author_id := auth.uid();
    NEW.author_name := public.daily_qt_display_name(auth.uid());
    NEW.view_count := 0;
    NEW.created_at := now();
    NEW.updated_at := now();
    NEW.deleted_at := NULL;
  ELSE
    NEW.author_id := OLD.author_id;
    NEW.created_at := OLD.created_at;
    NEW.author_name := OLD.author_name;

    IF current_setting('daily_qt.allow_view_bump', true) = 'on' THEN
      NEW.view_count := OLD.view_count + 1;
    ELSE
      NEW.view_count := OLD.view_count;
    END IF;

    NEW.updated_at := now();
  END IF;

  IF NEW.status = 'published' AND NEW.published_at IS NULL THEN
    NEW.published_at := now();
  END IF;

  IF NEW.status = 'draft' THEN
    NEW.published_at := NULL;
  END IF;

  IF NEW.status = 'scheduled' AND NEW.published_at IS NULL THEN
    RAISE EXCEPTION '예약 공개 일시를 입력해 주세요.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_daily_qt_posts_before_write ON public.daily_qt_posts;
CREATE TRIGGER trg_daily_qt_posts_before_write
  BEFORE INSERT OR UPDATE ON public.daily_qt_posts
  FOR EACH ROW
  EXECUTE FUNCTION public.daily_qt_posts_before_write();

CREATE OR REPLACE FUNCTION public.publish_due_daily_qt_posts()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer := 0;
BEGIN
  IF NOT public.daily_qt_can_read() AND NOT public.daily_qt_can_manage() THEN
    RETURN 0;
  END IF;

  UPDATE public.daily_qt_posts
  SET
    status = 'published',
    updated_at = now()
  WHERE status = 'scheduled'
    AND deleted_at IS NULL
    AND published_at IS NOT NULL
    AND published_at <= now();

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN coalesce(v_count, 0);
END;
$$;

CREATE OR REPLACE FUNCTION public.daily_qt_viewer_access()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mode text := public.daily_qt_access_mode();
  v_manage boolean := public.daily_qt_can_manage();
  v_read boolean := public.daily_qt_can_read();
BEGIN
  RETURN jsonb_build_object(
    'mode', v_mode,
    'can_access', v_read,
    'can_write', v_manage,
    'can_read_drafts', v_manage
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.increment_daily_qt_view(p_post_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
  v_post public.daily_qt_posts%ROWTYPE;
BEGIN
  PERFORM public.publish_due_daily_qt_posts();

  SELECT * INTO v_post
  FROM public.daily_qt_posts
  WHERE id = p_post_id;

  IF v_post.id IS NULL OR v_post.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION '게시글을 찾을 수 없습니다.';
  END IF;

  IF public.daily_qt_can_manage() THEN
    NULL;
  ELSIF public.daily_qt_can_read()
    AND public.daily_qt_post_is_visible(v_post.status, v_post.published_at, v_post.deleted_at) THEN
    NULL;
  ELSE
    RAISE EXCEPTION '권한이 없습니다.';
  END IF;

  PERFORM set_config('daily_qt.allow_view_bump', 'on', true);

  UPDATE public.daily_qt_posts
  SET view_count = view_count + 1
  WHERE id = p_post_id
  RETURNING view_count INTO v_count;

  RETURN coalesce(v_count, 0);
END;
$$;

CREATE OR REPLACE FUNCTION public.record_daily_qt_participation(p_post_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_post public.daily_qt_posts%ROWTYPE;
  v_date date := (timezone('Asia/Seoul', now()))::date;
  v_inserted boolean := false;
BEGIN
  IF auth.uid() IS NULL OR NOT public.daily_qt_can_participate() THEN
    RAISE EXCEPTION '권한이 없습니다.';
  END IF;

  PERFORM public.publish_due_daily_qt_posts();

  SELECT * INTO v_post
  FROM public.daily_qt_posts
  WHERE id = p_post_id;

  IF v_post.id IS NULL OR v_post.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION '게시글을 찾을 수 없습니다.';
  END IF;

  IF NOT public.daily_qt_can_manage()
    AND NOT public.daily_qt_post_is_visible(v_post.status, v_post.published_at, v_post.deleted_at) THEN
    RAISE EXCEPTION '권한이 없습니다.';
  END IF;

  INSERT INTO public.daily_qt_participants (
    user_id,
    post_id,
    participation_date,
    participated_at,
    name_visible
  )
  VALUES (
    auth.uid(),
    p_post_id,
    v_date,
    now(),
    true
  )
  ON CONFLICT (user_id, participation_date) DO NOTHING;

  v_inserted := FOUND;

  RETURN jsonb_build_object(
    'participation_date', v_date,
    'recorded', v_inserted
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.list_daily_qt_participants(p_date date DEFAULT NULL)
RETURNS TABLE (
  display_name text,
  role_label text,
  participated_at timestamptz,
  name_visible boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_date date := coalesce(p_date, (timezone('Asia/Seoul', now()))::date);
BEGIN
  IF NOT public.daily_qt_can_read() THEN
    RAISE EXCEPTION '권한이 없습니다.';
  END IF;

  IF public.daily_qt_access_mode() = 'public' AND auth.uid() IS NULL THEN
    RAISE EXCEPTION '권한이 없습니다.';
  END IF;

  RETURN QUERY
  SELECT
    CASE
      WHEN p.name_visible THEN public.daily_qt_display_name(p.user_id)
      ELSE '비공개'
    END AS display_name,
    CASE
      WHEN p.name_visible THEN public.daily_qt_role_label(p.user_id)
      ELSE ''
    END AS role_label,
    p.participated_at,
    p.name_visible
  FROM public.daily_qt_participants AS p
  WHERE p.participation_date = v_date
  ORDER BY p.participated_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.count_daily_qt_participants(p_date date DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_date date := coalesce(p_date, (timezone('Asia/Seoul', now()))::date);
  v_count integer;
BEGIN
  IF NOT public.daily_qt_can_read() THEN
    RAISE EXCEPTION '권한이 없습니다.';
  END IF;

  SELECT count(*)::integer INTO v_count
  FROM public.daily_qt_participants
  WHERE participation_date = v_date;

  RETURN coalesce(v_count, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.publish_due_daily_qt_posts() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.daily_qt_viewer_access() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.increment_daily_qt_view(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_daily_qt_participation(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.list_daily_qt_participants(date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.count_daily_qt_participants(date) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.publish_due_daily_qt_posts() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.daily_qt_viewer_access() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_daily_qt_view(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_daily_qt_participation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_daily_qt_participants(date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.count_daily_qt_participants(date) TO authenticated;

ALTER TABLE public.daily_qt_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_qt_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_qt_participants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS daily_qt_settings_select ON public.daily_qt_settings;
CREATE POLICY daily_qt_settings_select
  ON public.daily_qt_settings
  FOR SELECT
  TO anon, authenticated
  USING (false);

DROP POLICY IF EXISTS daily_qt_posts_select ON public.daily_qt_posts;
CREATE POLICY daily_qt_posts_select
  ON public.daily_qt_posts
  FOR SELECT
  TO anon, authenticated
  USING (
    public.daily_qt_can_manage()
    OR (
      public.daily_qt_can_read()
      AND public.daily_qt_post_is_visible(status, published_at, deleted_at)
    )
  );

DROP POLICY IF EXISTS daily_qt_posts_insert ON public.daily_qt_posts;
CREATE POLICY daily_qt_posts_insert
  ON public.daily_qt_posts
  FOR INSERT
  TO authenticated
  WITH CHECK (public.daily_qt_can_manage());

DROP POLICY IF EXISTS daily_qt_posts_update ON public.daily_qt_posts;
CREATE POLICY daily_qt_posts_update
  ON public.daily_qt_posts
  FOR UPDATE
  TO authenticated
  USING (public.daily_qt_can_manage())
  WITH CHECK (public.daily_qt_can_manage());

DROP POLICY IF EXISTS daily_qt_posts_delete ON public.daily_qt_posts;
CREATE POLICY daily_qt_posts_delete
  ON public.daily_qt_posts
  FOR DELETE
  TO authenticated
  USING (public.daily_qt_can_manage());

DROP POLICY IF EXISTS daily_qt_participants_select ON public.daily_qt_participants;
CREATE POLICY daily_qt_participants_select
  ON public.daily_qt_participants
  FOR SELECT
  TO authenticated
  USING (public.daily_qt_can_read());

REVOKE ALL ON TABLE public.daily_qt_settings FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.daily_qt_posts FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.daily_qt_participants FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.daily_qt_posts TO authenticated;
GRANT SELECT ON TABLE public.daily_qt_posts TO anon;
GRANT SELECT ON TABLE public.daily_qt_participants TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'daily-qt-media',
  'daily-qt-media',
  false,
  26214400,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE
SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS daily_qt_media_select ON storage.objects;
CREATE POLICY daily_qt_media_select
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (
    bucket_id = 'daily-qt-media'
    AND public.daily_qt_can_read()
  );

DROP POLICY IF EXISTS daily_qt_media_insert ON storage.objects;
CREATE POLICY daily_qt_media_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'daily-qt-media'
    AND public.daily_qt_can_manage()
  );

DROP POLICY IF EXISTS daily_qt_media_update ON storage.objects;
CREATE POLICY daily_qt_media_update
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'daily-qt-media'
    AND public.daily_qt_can_manage()
  )
  WITH CHECK (
    bucket_id = 'daily-qt-media'
    AND public.daily_qt_can_manage()
  );

DROP POLICY IF EXISTS daily_qt_media_delete ON storage.objects;
CREATE POLICY daily_qt_media_delete
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'daily-qt-media'
    AND public.daily_qt_can_manage()
  );

NOTIFY pgrst, 'reload schema';

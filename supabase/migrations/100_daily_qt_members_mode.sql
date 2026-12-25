-- Daily meditation members mode.
-- Logged-in members with a profile can read published posts.
-- Super admin and the senior pastor can write and manage.
-- Guests cannot read posts or images.
-- Public mode stays available and is not activated here.

ALTER TABLE public.daily_qt_settings
  DROP CONSTRAINT IF EXISTS daily_qt_settings_access_mode_check;

ALTER TABLE public.daily_qt_settings
  ADD CONSTRAINT daily_qt_settings_access_mode_check
  CHECK (access_mode IN ('review', 'members', 'public'));

COMMENT ON TABLE public.daily_qt_settings IS
  '매일 묵상 접근 모드. review = 검수, members = 로그인 회원 열람, public = 기존 공개 정책.';

CREATE OR REPLACE FUNCTION public.daily_qt_member_profile()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE user_id = public.effective_user_id()
    );
$$;

REVOKE ALL ON FUNCTION public.daily_qt_member_profile() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.daily_qt_can_manage()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN public.daily_qt_access_mode() = 'review' THEN public.is_super_admin()
    ELSE
      public.is_super_admin()
      OR public.is_senior_pastor()
      OR public.is_pastor_story_designated_writer()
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
    WHEN public.daily_qt_access_mode() = 'public' THEN auth.uid() IS NOT NULL
    WHEN public.daily_qt_access_mode() = 'members' THEN public.daily_qt_member_profile()
    ELSE public.daily_qt_can_review_read()
  END;
$$;

CREATE OR REPLACE FUNCTION public.daily_qt_can_participate()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.daily_qt_can_read() AND auth.uid() IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.daily_qt_media_readable(p_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.daily_qt_can_manage()
    OR (
      public.daily_qt_can_read()
      AND EXISTS (
        SELECT 1
        FROM public.daily_qt_posts AS post
        WHERE public.daily_qt_post_is_visible(post.status, post.published_at, post.deleted_at)
          AND (
            post.thumbnail_path = p_name
            OR p_name = ANY (post.content_image_paths)
            OR p_name LIKE ('posts/' || post.id::text || '/%')
          )
      )
    );
$$;

REVOKE ALL ON FUNCTION public.daily_qt_can_manage() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.daily_qt_can_read() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.daily_qt_can_participate() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.daily_qt_media_readable(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.daily_qt_can_manage() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.daily_qt_can_read() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.daily_qt_media_readable(text) TO anon, authenticated;

DROP POLICY IF EXISTS daily_qt_media_select ON storage.objects;
CREATE POLICY daily_qt_media_select
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (
    bucket_id = 'daily-qt-media'
    AND public.daily_qt_media_readable(name)
  );

UPDATE public.daily_qt_settings
SET access_mode = 'members',
    updated_at = now()
WHERE id = 1;

NOTIFY pgrst, 'reload schema';

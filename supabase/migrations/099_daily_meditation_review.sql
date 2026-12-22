-- Daily meditation review mode.
-- Super admin can read and manage.
-- Senior pastor can read. Members and guests cannot.
-- Adds optional scripture_text without changing existing posts.

ALTER TABLE public.daily_qt_posts
  ADD COLUMN IF NOT EXISTS scripture_text text;

COMMENT ON COLUMN public.daily_qt_posts.scripture_text IS
  '매일 묵상 성경 말씀. 일반 텍스트. 기존 게시글은 NULL.';

UPDATE public.daily_qt_settings
SET access_mode = 'review',
    updated_at = now()
WHERE id = 1;

CREATE OR REPLACE FUNCTION public.daily_qt_can_review_read()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_super_admin()
    OR public.is_senior_pastor()
    OR public.is_pastor_story_designated_writer();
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
      OR public.is_senior_pastor()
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
    WHEN public.daily_qt_access_mode() = 'public' THEN auth.uid() IS NOT NULL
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
  SELECT CASE
    WHEN public.daily_qt_access_mode() = 'public' THEN auth.uid() IS NOT NULL
    ELSE public.daily_qt_can_review_read()
  END;
$$;

REVOKE ALL ON FUNCTION public.daily_qt_can_review_read() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.daily_qt_can_manage() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.daily_qt_can_read() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.daily_qt_can_participate() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.daily_qt_can_manage() TO authenticated;
GRANT EXECUTE ON FUNCTION public.daily_qt_can_read() TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

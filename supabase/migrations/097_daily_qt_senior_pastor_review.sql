-- Review mode stays closed to members.
-- Super admin and the senior pastor can read, write, and participate.

CREATE OR REPLACE FUNCTION public.daily_qt_can_review()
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

REVOKE ALL ON FUNCTION public.daily_qt_can_review() FROM PUBLIC, anon, authenticated;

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
    ELSE public.daily_qt_can_review()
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
    ELSE public.daily_qt_can_review()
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
    ELSE public.daily_qt_can_review()
  END;
$$;

REVOKE ALL ON FUNCTION public.daily_qt_can_manage() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.daily_qt_can_read() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.daily_qt_can_participate() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.daily_qt_can_manage() TO authenticated;
GRANT EXECUTE ON FUNCTION public.daily_qt_can_read() TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

-- Logged-in members can read daily QT.
-- Super admin and the senior pastor keep write and delete.

UPDATE public.daily_qt_settings
SET access_mode = 'public',
    updated_at = now()
WHERE id = 1;

CREATE OR REPLACE FUNCTION public.daily_qt_can_manage()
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

CREATE OR REPLACE FUNCTION public.daily_qt_can_read()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.daily_qt_can_participate()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL;
$$;

REVOKE ALL ON FUNCTION public.daily_qt_can_manage() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.daily_qt_can_read() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.daily_qt_can_participate() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.daily_qt_can_manage() TO authenticated;
GRANT EXECUTE ON FUNCTION public.daily_qt_can_read() TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

-- SEC-002: members cannot change role, user id, or another member's row.
-- SEC-001 is restated at the end so a fresh run of 001–089 stays closed
-- even if 017 ran earlier in the same sequence.
-- Do not re-run 008, 017, or fix_account_recovery.sql after this file.
-- If those files were run again, re-apply this file. Do not restore the old grants.

CREATE OR REPLACE FUNCTION public.protect_profile_privileges()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  privileged_db_role boolean := current_user IN ('postgres', 'supabase_admin');
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF coalesce(NEW.role, 'member') IS DISTINCT FROM 'member'
       AND NOT privileged_db_role
       AND NOT public.is_super_admin() THEN
      RAISE EXCEPTION '가입 시 권한은 일반 회원만 가능합니다.'
        USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION '회원 식별자는 변경할 수 없습니다.'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role
     AND NOT privileged_db_role
     AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION '권한은 변경할 수 없습니다.'
      USING ERRCODE = '42501';
  END IF;

  IF (
      NEW.security_question IS DISTINCT FROM OLD.security_question
      OR NEW.security_answer_hash IS DISTINCT FROM OLD.security_answer_hash
    )
    AND current_setting('skylove.allow_security_recovery', true) IS DISTINCT FROM 'on'
    AND NOT privileged_db_role THEN
    RAISE EXCEPTION '보안 질문은 전용 기능으로만 변경할 수 있습니다.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_privileges ON public.profiles;

CREATE TRIGGER trg_protect_profile_privileges
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_privileges();

-- Table-level UPDATE would ignore column grants. Remove it, then grant
-- only the fields the member edit screen writes.
REVOKE UPDATE ON TABLE public.profiles FROM PUBLIC, anon, authenticated;

GRANT UPDATE (
  username,
  name,
  birth_date,
  email,
  phone,
  congregant_type,
  attending_church,
  nickname,
  nickname_enabled
) ON TABLE public.profiles TO authenticated;

-- Same caller rules as 088. The recovery flag lets this function update
-- the security columns while a direct member UPDATE cannot.
CREATE OR REPLACE FUNCTION public.set_profile_security_recovery(
  p_user_id uuid,
  p_security_question text,
  p_security_answer text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid uuid := auth.uid();
  normalized_answer text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION '로그인이 필요합니다.'
      USING ERRCODE = '42501';
  END IF;

  IF p_user_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION '본인 계정만 보안 질문을 변경할 수 있습니다.'
      USING ERRCODE = '42501';
  END IF;

  IF p_security_question IS NULL OR trim(p_security_question) = '' THEN
    RAISE EXCEPTION 'Security question is required';
  END IF;

  normalized_answer := public.normalize_security_answer(p_security_answer);

  IF normalized_answer IS NULL OR normalized_answer = '' THEN
    RAISE EXCEPTION 'Security answer is required';
  END IF;

  PERFORM set_config('skylove.allow_security_recovery', 'on', true);

  UPDATE public.profiles
  SET
    security_question = trim(p_security_question),
    security_answer_hash = crypt(normalized_answer, gen_salt('bf'))
  WHERE user_id = v_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION '회원 정보를 찾을 수 없습니다.'
      USING ERRCODE = 'P0002';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.set_profile_security_recovery(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_profile_security_recovery(uuid, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.set_profile_security_recovery(uuid, text, text) TO authenticated;

NOTIFY pgrst, 'reload schema';

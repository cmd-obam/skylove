-- SEC-001: only the signed-in member can set their own recovery question.
-- The target row is auth.uid(). A client-supplied user id is not trusted.
-- Re-applying 008, 017, or fix_account_recovery.sql restores the open function.
-- Rollback is re-applying this file, not those older files.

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

COMMENT ON FUNCTION public.set_profile_security_recovery(uuid, text, text) IS
  'Sets the signed-in user recovery question. Rejects anon and any other user id.';

REVOKE ALL ON FUNCTION public.set_profile_security_recovery(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_profile_security_recovery(uuid, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.set_profile_security_recovery(uuid, text, text) TO authenticated;

NOTIFY pgrst, 'reload schema';

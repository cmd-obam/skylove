import { handleOptionsRequest, jsonResponse, withCors } from '../_shared/cors.ts'

/**
 * Security-answer password replacement is disabled (SEC-001).
 * Password changes go through a signed-in Supabase session
 * (email OTP, then auth.updateUser). This function must not
 * call the admin API or read a new password.
 */
Deno.serve(
  withCors(async (req) => {
    if (req.method === 'OPTIONS') {
      return handleOptionsRequest()
    }

    if (req.method !== 'POST') {
      return jsonResponse({ error: 'method_not_allowed', message: 'POST만 허용됩니다.' }, 405)
    }

    return jsonResponse(
      {
        error: 'recovery_disabled',
        message: '보안 질문만으로 비밀번호를 바꿀 수 없습니다. 이메일 인증 후 다시 설정해주세요.',
      },
      403,
    )
  }),
)

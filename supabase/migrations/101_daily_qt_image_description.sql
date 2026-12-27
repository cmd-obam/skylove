-- Optional featured-image description for daily meditation posts.
-- Existing posts stay unchanged. NULL means no description.

ALTER TABLE public.daily_qt_posts
  ADD COLUMN IF NOT EXISTS image_description text;

COMMENT ON COLUMN public.daily_qt_posts.image_description IS
  '매일 묵상 대표 이미지 설명. 일반 텍스트. 기존 게시글은 NULL.';

NOTIFY pgrst, 'reload schema';

-- Attribute only the signup path. No sender ID, cookies, full URLs or free text.
alter table public.users add column if not exists signup_source text
  check (signup_source in ('direct','home','calculator','challenge','friend_challenge','android_beta','tamil_demo','student_demo','github'));
notify pgrst,'reload schema';

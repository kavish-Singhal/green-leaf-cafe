-- Creates an owner account (auth user + auth identity + public.owners row).
-- Replace BOTH placeholders before running:
--   supabase db query --file supabase/create_owner.sql --remote=<project-ref> --yes
-- The password must be at least 6 characters. No email is sent.
with new_user as (
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, created_at, updated_at,
    raw_app_meta_data, raw_user_meta_data, is_sso_user,
    confirmation_token, recovery_token, email_change_token_new,
    email_change, email_change_token_current, reauthentication_token,
    phone, phone_change, phone_change_token
  )
  values (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated',
    'OWNER_EMAIL_HERE',
    extensions.crypt('OWNER_PASSWORD_HERE', extensions.gen_salt('bf', 10)),
    now(), now(), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Owner"}'::jsonb,
    false, '', '', '', '', '', '', '', '', ''
  )
  returning id, email
),
new_identity as (
  insert into auth.identities (
    provider_id, user_id, identity_data, provider,
    last_sign_in_at, created_at, updated_at
  )
  select email, id,
         jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
         'email', now(), now(), now()
  from new_user
  returning user_id
)
insert into public.owners (user_id)
select id from new_user
returning user_id;

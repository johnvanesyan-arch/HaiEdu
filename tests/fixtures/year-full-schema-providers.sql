-- Only used in the disposable PostgreSQL 17.6 harness. Empty provider shells
-- supply the column shapes used by the application and the managed SQL package.
-- There is no sign-in, user service, file storage, or scheduler in this test.
create type auth.aal_level as enum ('aal1','aal2','aal3');
create table auth.users (
  instance_id uuid, id uuid primary key, aud varchar(255), role varchar(255),
  email varchar(255), encrypted_password varchar(255), email_confirmed_at timestamptz,
  invited_at timestamptz, confirmation_token varchar(255), confirmation_sent_at timestamptz,
  recovery_token varchar(255), recovery_sent_at timestamptz, email_change_token_new varchar(255),
  email_change varchar(255), email_change_sent_at timestamptz, last_sign_in_at timestamptz,
  raw_app_meta_data jsonb, raw_user_meta_data jsonb, is_super_admin boolean,
  created_at timestamptz, updated_at timestamptz, phone text, phone_confirmed_at timestamptz,
  phone_change text, phone_change_token varchar(255), phone_change_sent_at timestamptz,
  confirmed_at timestamptz generated always as (least(email_confirmed_at,phone_confirmed_at)) stored,
  email_change_token_current varchar(255), email_change_confirm_status smallint,
  banned_until timestamptz, reauthentication_token varchar(255), reauthentication_sent_at timestamptz,
  is_sso_user boolean not null default false, deleted_at timestamptz,
  is_anonymous boolean not null default false
);
create table auth.sessions (
  id uuid primary key, user_id uuid not null references auth.users(id),
  created_at timestamptz, updated_at timestamptz, factor_id uuid, aal auth.aal_level,
  not_after timestamptz, refreshed_at timestamp, user_agent text, ip inet, tag text,
  oauth_client_id uuid, refresh_token_hmac_key text, refresh_token_counter bigint, scopes text
);
alter table auth.users owner to supabase_auth_admin;
alter table auth.sessions owner to supabase_auth_admin;
create schema storage authorization supabase_storage_admin;
create table storage.objects (id uuid primary key);
create schema cron;
create table cron.job (jobid bigint primary key, active boolean, schedule text, jobname text, username text, database text);
create table cron.job_run_details (runid bigint primary key, jobid bigint, status text, end_time timestamptz, start_time timestamptz);

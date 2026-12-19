-- 한울림 행운추첨: 참석자 명단 저장 (private 프로젝트의 SQL Editor에서 한 번 실행)
-- 표는 밖에서 직접 못 읽고, 암호가 맞아야 아래 두 함수로만 읽고 쓴다.
-- 암호를 잊었으면:  delete from public.ld_roster;

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.ld_roster (
  id int primary key default 1 check (id = 1),
  code_hash text not null,
  names jsonb not null default '[]',
  updated_at timestamptz not null default now()
);
alter table public.ld_roster enable row level security;
revoke all on public.ld_roster from anon, authenticated;

-- 처음 저장하는 암호가 이 명단의 암호가 된다
create or replace function public.ld_save(p_code text, p_names jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare r public.ld_roster;
begin
  if coalesce(length(p_code), 0) < 6 then return jsonb_build_object('status', 'short'); end if;
  if p_names is null or jsonb_typeof(p_names) <> 'array' or octet_length(p_names::text) > 30000 then
    return jsonb_build_object('status', 'bad');
  end if;
  select * into r from public.ld_roster where id = 1;
  if not found then
    insert into public.ld_roster (code_hash, names) values (crypt(p_code, gen_salt('bf')), p_names);
  elsif r.code_hash <> crypt(p_code, r.code_hash) then
    perform pg_sleep(1); -- 암호 마구 넣기 늦추기
    return jsonb_build_object('status', 'wrong');
  else
    update public.ld_roster set names = p_names, updated_at = now() where id = 1;
  end if;
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.ld_load(p_code text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare r public.ld_roster;
begin
  select * into r from public.ld_roster where id = 1;
  if not found then return jsonb_build_object('status', 'none'); end if;
  if r.code_hash <> crypt(coalesce(p_code, ''), r.code_hash) then
    perform pg_sleep(1);
    return jsonb_build_object('status', 'wrong');
  end if;
  return jsonb_build_object('status', 'ok', 'names', r.names);
end $$;

revoke execute on function public.ld_save(text, jsonb), public.ld_load(text) from public;
grant execute on function public.ld_save(text, jsonb), public.ld_load(text) to anon, authenticated;
notify pgrst, 'reload schema';

-- Chạy 1 lần trong Supabase SQL Editor.
-- Tạo 2 hàm RPC để frontend đọc/ghi state mà không cần backend Node.

create table if not exists public.mi_secrets (
  name text primary key,
  value text not null
);
alter table public.mi_secrets enable row level security;
revoke all on table public.mi_secrets from anon, authenticated;

insert into public.mi_secrets(name, value)
values ('sync_key', 'YOUR_SYNC_KEY')
on conflict (name) do update set value = excluded.value;

create or replace function public.mi_get_state()
returns jsonb
language sql
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'state', jsonb_set(
      s.state,
      '{users}',
      coalesce((
        select jsonb_agg(u - 'passHash')
        from jsonb_array_elements(coalesce(s.state->'users', '[]'::jsonb)) as u
      ), '[]'::jsonb)
    ),
    'rev', s.rev
  )
  from public.mi_state s
  where s.id = 1;
$$;

revoke all on function public.mi_get_state() from public;
grant execute on function public.mi_get_state() to anon;

create or replace function public.mi_put_state(p_state jsonb, p_rev integer, p_key text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_cur public.mi_state%rowtype;
  v_users jsonb;
  v_new_rev integer;
  v_kind text;
begin
  if p_key is distinct from (select value from public.mi_secrets where name = 'sync_key') then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;

  if p_state is null
     or (p_state->>'ver') is distinct from '3'
     or jsonb_typeof(p_state->'docs') is distinct from 'object'
     or jsonb_typeof(p_state->'users') is distinct from 'array' then
    return jsonb_build_object('ok', false, 'code', 'INVALID');
  end if;

  foreach v_kind in array array['openings','receipts','costs','outbounds','returns','disposals','adjustments'] loop
    if jsonb_typeof(p_state->'docs'->v_kind) is distinct from 'array' then
      return jsonb_build_object('ok', false, 'code', 'INVALID');
    end if;
  end loop;

  select * into v_cur from public.mi_state where id = 1 for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'NO_STATE');
  end if;

  if p_rev is null or p_rev <> v_cur.rev then
    return jsonb_build_object('ok', false, 'code', 'CONFLICT', 'rev', v_cur.rev);
  end if;

  select coalesce(jsonb_agg(
    case
      when o.old_u is not null and not (u ? 'passHash')
        then u || jsonb_build_object('passHash', o.old_u->'passHash')
      else u
    end
  ), '[]'::jsonb)
  into v_users
  from jsonb_array_elements(p_state->'users') as u
  left join lateral (
    select ou as old_u
    from jsonb_array_elements(coalesce(v_cur.state->'users', '[]'::jsonb)) as ou
    where (ou->>'id') = (u->>'id')
       or ((ou->>'username') is not null and (ou->>'username') = (u->>'username'))
    limit 1
  ) as o on true;

  update public.mi_state
  set state = jsonb_set(p_state, '{users}', v_users),
      rev = rev + 1,
      updated_at = now()
  where id = 1
  returning rev into v_new_rev;

  return jsonb_build_object('ok', true, 'rev', v_new_rev);
end;
$$;

revoke all on function public.mi_put_state(jsonb, integer, text) from public;
grant execute on function public.mi_put_state(jsonb, integer, text) to anon;

notify pgrst, 'reload schema';
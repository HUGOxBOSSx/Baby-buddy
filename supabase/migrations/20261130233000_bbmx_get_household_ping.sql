-- Lightweight household ping lookup used by web/mobile foreground sync.
-- Exposes only ping metadata, never the full household payload.
create or replace function public.bbmx_get_household_ping(p_channel_id uuid)
returns table (
  ping_updated_at timestamp with time zone,
  ping_updated_by_device text
)
language sql
security definer
set search_path to 'public'
as $function$
  select p.updated_at, p.updated_by_device
  from public.family_sync_pings p
  where p.channel_id = p_channel_id
  limit 1;
$function$;

revoke all on function public.bbmx_get_household_ping(uuid) from public;
grant execute on function public.bbmx_get_household_ping(uuid) to anon, authenticated;

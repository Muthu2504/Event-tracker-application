create table public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (length(title) between 1 and 300),
  source_url text,
  canonical_url text,
  type text check (type in ('hackathon','designathon','conference','expo','workshop','competition','meetup')),
  organizer text,
  description text,
  image_url text,
  mode text check (mode in ('online','offline','hybrid')),
  location text,
  country text,
  fee_type text check (fee_type in ('free','paid')),
  fee_amount numeric check (fee_amount >= 0),
  currency text,
  timezone text not null,
  -- Wall-clock values in `timezone`: 'YYYY-MM-DD' or 'YYYY-MM-DDTHH:mm'.
  registration_open text,
  registration_close text,
  submission_deadline text,
  result_date text,
  event_start text,
  event_end text,
  status text not null default 'saved' check (status in ('saved','interested','registered','skipped','attended')),
  tags text[] not null default '{}',
  notes text,
  disabled_reminders text[] not null default '{}',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index events_user_idx on public.events (user_id) where deleted_at is null;

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  user_id uuid not null,
  key text not null,
  kind text not null check (kind in ('registration','submission','event_start')),
  remind_at timestamptz not null,
  deadline_at timestamptz not null,
  state text not null default 'scheduled' check (state in ('scheduled','sending','sent','cancelled','missed','off')),
  attempts integer not null default 0,
  last_error text,
  claimed_at timestamptz,
  sent_at timestamptz,
  acknowledged_at timestamptz,
  unique (event_id, key),
  -- The pair keeps a reminder's owner the same as its event's owner.
  foreign key (event_id, user_id) references public.events (id, user_id) on delete cascade
);
create index reminders_due_idx on public.reminders (remind_at) where state in ('scheduled','sending');

create table public.settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  timezone text not null default 'Asia/Kolkata',
  send_time text not null default '09:00',
  offsets jsonb not null default '{"registration":[3,1],"submission":[2],"event_start":[1]}',
  feed_token text not null unique,
  last_timer_run timestamptz
);

alter table public.events enable row level security;
alter table public.reminders enable row level security;
alter table public.settings enable row level security;

create policy own_events on public.events for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_reminders on public.reminders for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_settings on public.settings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.events, public.reminders, public.settings from anon;
grant select, insert, update, delete on public.events, public.reminders, public.settings to authenticated, service_role;

create function public.claim_due_reminders(p_now timestamptz, p_limit integer)
returns setof public.reminders
language sql
set search_path = ''
as $$
  update public.reminders r
     set state = 'sending', claimed_at = p_now
   where r.id in (
     select d.id
       from public.reminders d
       join public.events e on e.id = d.event_id and e.deleted_at is null
      where (d.state = 'scheduled' and d.remind_at <= p_now)
         or (d.state = 'sending' and d.claimed_at < p_now - interval '10 minutes')
      order by d.remind_at
      limit p_limit
      for update of d skip locked
   )
  returning r.*;
$$;
revoke execute on function public.claim_due_reminders(timestamptz, integer) from public, anon, authenticated;
grant execute on function public.claim_due_reminders(timestamptz, integer) to service_role;

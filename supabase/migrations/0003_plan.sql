-- The dated steps towards a submission: [{"text": "Concept", "by": "2027-01-20", "done": false}]
-- Until this has run, the app works as before and only a plan cannot be saved.
alter table public.events add column plan jsonb not null default '[]';

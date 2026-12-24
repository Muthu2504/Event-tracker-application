-- One switch for every reminder email, shown in Settings.
-- Until this has run, the app works as before and only that switch cannot be saved.
alter table public.settings add column emails_on boolean not null default true;

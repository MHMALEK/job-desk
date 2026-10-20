do $$
declare
  constraint_name text;
begin
  select conname into constraint_name
  from pg_constraint
  where conrelid = 'public.materials'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) ilike '%kind%';
  if constraint_name is not null then
    execute format('alter table public.materials drop constraint %I', constraint_name);
  end if;
end $$;

alter table public.materials
  add constraint materials_kind_check
  check (kind in ('cv', 'letter', 'evaluation', 'interview'));

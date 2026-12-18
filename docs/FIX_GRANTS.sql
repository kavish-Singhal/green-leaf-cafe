-- Give the website permission to READ the tables.
-- RLS still controls which rows each user can see.
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to anon, authenticated;

notify pgrst, 'reload schema';

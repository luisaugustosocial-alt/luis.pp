-- Study Hall — RLS das tabelas study_hall_* (projeto Supabase do luis.pp)
--
-- POR QUE: as tabelas study_hall_* não estavam em nenhum SQL do repo,
-- então não dá para conferir pelo código se a policy é "qualquer
-- autenticado" — e o cadastro público (e-mail/Google) estava aberto no
-- front, ou seja, qualquer pessoa podia criar conta. Se a policy atual
-- for aberta para authenticated, ela lê/edita os dados do espaço.
--
-- COMO APLICAR (pendente, fazer no SQL Editor do Supabase):
-- 1. Authentication > Providers: desligar "Allow new users to sign up"
--    (e-mail) e, se não usar, o provedor Google. Isso fecha a porta.
-- 2. Rodar SÓ o bloco "allowlist" abaixo e inserir o seu user_id
--    (Authentication > Users > seu usuário > UID):
--      insert into public.study_hall_members (user_id) values ('SEU-UID');
-- 3. Rodar o resto do arquivo. Conferir entrando no Estudo Hall:
--    matérias, arquivos, mural e planejamento têm de carregar.
--    Se algo sumir, o UID inserido não é o da conta que você usa.
-- 4. Bucket study-hall-files: conferir em Storage que é privado e que
--    a policy de storage.objects exige membro (modelo no fim do arquivo).
--
-- Nada aqui apaga dados: só liga RLS e troca policies.

-- Allowlist: quem pode acessar o espaço compartilhado do Study Hall.
create table if not exists public.study_hall_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now()
);
alter table public.study_hall_members enable row level security;
revoke all on public.study_hall_members from anon, authenticated;

-- Tabelas do espaço compartilhado (linhas com user_id fixo do espaço):
-- só membros da allowlist.
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'study_hall_subjects', 'study_hall_documents', 'study_hall_semesters',
    'study_hall_academic_planner', 'study_hall_academic_notices',
    'study_hall_academic_timetables'
  ] loop
    if to_regclass('public.' || tbl) is not null then
      execute format('alter table public.%I enable row level security', tbl);
      execute format('drop policy if exists "Study Hall members manage rows" on public.%I', tbl);
      execute format(
        'create policy "Study Hall members manage rows" on public.%I '
        'for all to authenticated '
        'using (exists (select 1 from public.study_hall_members m where m.user_id = (select auth.uid()))) '
        'with check (exists (select 1 from public.study_hall_members m where m.user_id = (select auth.uid())))',
        tbl);
    end if;
  end loop;
end $$;

-- Perfil e push: cada usuário só nos próprios registros.
do $$
declare
  tbl text;
begin
  foreach tbl in array array['study_hall_profiles', 'study_hall_push_subscriptions'] loop
    if to_regclass('public.' || tbl) is not null then
      execute format('alter table public.%I enable row level security', tbl);
      execute format('drop policy if exists "Users manage own rows" on public.%I', tbl);
      execute format(
        'create policy "Users manage own rows" on public.%I '
        'for all to authenticated '
        'using (user_id = (select auth.uid())) '
        'with check (user_id = (select auth.uid()))',
        tbl);
    end if;
  end loop;
end $$;

-- Storage (bucket privado study-hall-files): só membros.
-- Descomentar depois de confirmar o nome do bucket em Storage:
-- drop policy if exists "Study Hall members access files" on storage.objects;
-- create policy "Study Hall members access files" on storage.objects
--   for all to authenticated
--   using (bucket_id = 'study-hall-files' and exists (
--     select 1 from public.study_hall_members m where m.user_id = (select auth.uid())))
--   with check (bucket_id = 'study-hall-files' and exists (
--     select 1 from public.study_hall_members m where m.user_id = (select auth.uid())));

-- Luis.pp — esquema do espaço acadêmico compartilhado
--
-- Modelo real do app (src/main.jsx): login anônimo do Supabase + PIN
-- validado pela função join_workspace. Todos os dados do espaço usam o
-- mesmo user_id fixo (WORKSPACE_OWNER_ID) e só podem ser lidos/alterados
-- por usuários autenticados que sejam membros do espaço
-- (tabela workspace_members). O PIN NÃO fica no código: fica o hash dele
-- em workspace_settings.
--
-- Atualizado em 2026-12-04 para refletir o banco real do projeto luis.pp
-- e o código do app. O esquema anterior usava RLS por usuário
-- (auth.uid() = user_id), mas o app nunca usa o id do usuário logado
-- para gravar dados — com o esquema antigo, todas as gravações seriam
-- negadas pelo RLS.
--
-- O que foi conferido nesta atualização:
-- . Colunas das tabelas subjects, documents, semesters, academic_planner,
--   academic_notices, academic_timetables e push_subscriptions foram
--   verificadas uma a uma contra o banco real via API (leitura anônima).
--   Não existe attendance_config em subjects, nem updated_at em subjects,
--   academic_planner, semesters ou documents, nem created_at em
--   academic_timetables — por isso essas colunas NÃO estão aqui.
-- . workspace_settings, workspace_members e join_workspace seguem o
--   esquema do Tulipa Room, que usa o mesmo modelo e o mesmo
--   WORKSPACE_OWNER_ID. A função join_workspace existe no banco real.
-- . academic_timetables.schedule é jsonb por inferência do código: a
--   tela de horários monta os dados a partir de
--   subjects.attendance_data.config.schedule e esta tabela só é usada
--   pelo backup/restauração do app. O tipo exato no banco real não foi
--   confirmado — conferir no Table Editor antes de uma instalação limpa.
-- . As tabelas push_cron_auth, push_notification_deliveries e
--   push_vapid_secrets existem no banco real, mas nenhum código deste
--   repositório as usa: são gerenciadas fora do app (cron/servidor) e
--   por isso não são definidas aqui.
-- . As tabelas study_hall_* ficam de fora de propósito: o Study Hall é
--   um sub-app em study-hall/ com esquema próprio.
--
-- Como usar: execute este arquivo no SQL Editor do projeto Supabase do
-- Luis.pp. Ele pode ser executado mais de uma vez sem apagar dados: as
-- tabelas só são criadas se não existirem e as colunas só são somadas
-- se faltarem. O PIN inicial '0000' só é inserido quando
-- workspace_settings está vazia — ele NÃO altera o PIN de um banco
-- que já existe. Troque o PIN após a primeira instalação.

create extension if not exists pgcrypto with schema extensions;

-- Espaço compartilhado: PIN (hash) e membros.
create table if not exists public.workspace_settings (
  id boolean primary key default true check (id),
  pin_hash text not null
);
insert into public.workspace_settings (id, pin_hash)
values (true, extensions.crypt('0000', extensions.gen_salt('bf')))
on conflict (id) do nothing;
alter table public.workspace_settings enable row level security;
revoke all on public.workspace_settings from anon, authenticated;

create table if not exists public.workspace_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now()
);
alter table public.workspace_members enable row level security;
drop policy if exists "Members read own membership" on public.workspace_members;
create policy "Members read own membership" on public.workspace_members
  for select to authenticated using (user_id = (select auth.uid()));

-- Valida o PIN e registra o usuário anônimo como membro do espaço.
-- Endurecimento 2026-12-22: trava global contra força bruta no PIN
-- (4 a 8 dígitos). 10 falhas seguidas bloqueiam novas tentativas por
-- 15 minutos. Retorna false em vez de raise exception no PIN errado:
-- exceção faria rollback e o contador de falhas nunca gravaria.
-- O front já trata false como falha (deploy do front ANTES deste SQL).
alter table public.workspace_settings
  add column if not exists failed_attempts integer not null default 0,
  add column if not exists locked_until timestamptz;
create or replace function public.join_workspace(p_pin text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  ok boolean;
  locked timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Sessão não autenticada';
  end if;
  -- Já é membro: sessão restaurada continua válida sem redigitar o PIN.
  if exists (select 1 from public.workspace_members where user_id = auth.uid()) then
    return true;
  end if;
  select locked_until into locked from public.workspace_settings where id = true;
  if locked is not null and locked > now() then
    return false;
  end if;
  select extensions.crypt(coalesce(p_pin, ''), pin_hash) = pin_hash into ok
    from public.workspace_settings where id = true;
  if coalesce(ok, false) = false then
    update public.workspace_settings
       set failed_attempts = failed_attempts + 1,
           locked_until = case when failed_attempts + 1 >= 10
                               then now() + interval '15 minutes' else locked_until end
     where id = true;
    return false;
  end if;
  update public.workspace_settings
     set failed_attempts = 0, locked_until = null where id = true;
  insert into public.workspace_members (user_id) values (auth.uid())
    on conflict (user_id) do nothing;
  return true;
end;
$$;
revoke all on function public.join_workspace(text) from public, anon;
grant execute on function public.join_workspace(text) to authenticated;

-- Matérias. O app lê id, name, semester, grade_data, attendance_data e
-- teacher_name; grava com upsert onConflict (user_id, semester, name).
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  semester text not null default '2026.1',
  user_id uuid not null default 'ead61e7c-19bc-462d-8055-90fd9768de26',
  grade_data jsonb not null default '{"columns":[]}'::jsonb,
  attendance_data jsonb not null default '{"records":[]}'::jsonb,
  teacher_name text,
  created_at timestamptz not null default now()
);
comment on column public.subjects.grade_data is
  'Avaliações e notas da disciplina, em JSON, isoladas por semestre.';
comment on column public.subjects.attendance_data is
  'Frequência da disciplina, em JSON: records e config (room, schedule).';
create unique index if not exists subjects_workspace_semester_name
  on public.subjects (user_id, semester, name);
create index if not exists subjects_user_id_idx on public.subjects (user_id);
-- Migração do esquema antigo (RLS por usuário): soma as colunas que
-- faltam, fixa o user_id compartilhado e remove a chave estrangeira
-- para auth.users, que não existe no modelo de espaço compartilhado.
alter table public.subjects add column if not exists teacher_name text;
alter table public.subjects add column if not exists grade_data jsonb not null default '{"columns":[]}'::jsonb;
alter table public.subjects add column if not exists attendance_data jsonb not null default '{"records":[]}'::jsonb;
alter table public.subjects alter column user_id set default 'ead61e7c-19bc-462d-8055-90fd9768de26';
alter table public.subjects drop constraint if exists subjects_user_id_fkey;

-- Biblioteca de arquivos. storage_path é o caminho no bucket
-- academic-files: "<WORKSPACE_OWNER_ID>/<id>-<nome do arquivo>".
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  name text not null,
  subject text not null default 'Sem matéria',
  description text not null default '',
  storage_path text not null unique,
  mime_type text not null default 'application/octet-stream',
  size_bytes bigint not null default 0,
  semester text not null default '2026.1',
  user_id uuid not null default 'ead61e7c-19bc-462d-8055-90fd9768de26',
  created_at timestamptz not null default now()
);
create index if not exists documents_user_created_idx
  on public.documents (user_id, created_at desc);
alter table public.documents add column if not exists semester text not null default '2026.1';
alter table public.documents add column if not exists user_id uuid not null default 'ead61e7c-19bc-462d-8055-90fd9768de26';
alter table public.documents alter column user_id set default 'ead61e7c-19bc-462d-8055-90fd9768de26';
alter table public.documents drop constraint if exists documents_user_id_fkey;

-- Semestres. O app grava com upsert onConflict (user_id, name).
create table if not exists public.semesters (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  user_id uuid not null default 'ead61e7c-19bc-462d-8055-90fd9768de26',
  created_at timestamptz not null default now(),
  unique (user_id, name)
);
alter table public.semesters alter column user_id set default 'ead61e7c-19bc-462d-8055-90fd9768de26';
alter table public.semesters drop constraint if exists semesters_user_id_fkey;

-- Planejamento geral. O app lê e grava title, category, due_date,
-- due_time, subject, description, completed, notification_config e
-- semester; grava com upsert onConflict (id) na restauração.
create table if not exists public.academic_planner (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default 'ead61e7c-19bc-462d-8055-90fd9768de26',
  semester text not null default '2026.1',
  title text not null,
  category text not null default 'Prova',
  due_date date not null,
  due_time time,
  subject text,
  description text not null default '',
  completed boolean not null default false,
  notification_config jsonb not null default '{"enabled":false}'::jsonb,
  created_at timestamptz not null default now()
);

-- Mural acadêmico. O app lê e grava title, body, kind, subject,
-- due_date, pinned, notification_config, semester e updated_at.
create table if not exists public.academic_notices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default 'ead61e7c-19bc-462d-8055-90fd9768de26',
  semester text not null default '2026.1',
  title text not null,
  body text not null default '',
  kind text not null default 'Anotação',
  subject text,
  due_date date,
  pinned boolean not null default false,
  notification_config jsonb not null default '{"enabled":false}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Horários. A tela do app NÃO lê esta tabela: ela monta o horário a
-- partir de subjects.attendance_data.config.schedule. A tabela só é
-- usada pelo backup (select *) e pela restauração (upsert onConflict
-- user_id, semester), por isso o conteúdo de schedule não é validado
-- pelo código. Ver comentário no cabeçalho deste arquivo.
create table if not exists public.academic_timetables (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default 'ead61e7c-19bc-462d-8055-90fd9768de26',
  semester text not null default '2026.1',
  schedule jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  unique (user_id, semester)
);
comment on column public.academic_timetables.schedule is
  'Horário do semestre em JSON. Tipo inferido do código; confirmar no banco real.';

-- Assinaturas de push do navegador. user_id aqui é o id do usuário
-- anônimo da sessão (session.user.id), não o WORKSPACE_OWNER_ID.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  expiration_time bigint,
  created_at timestamptz not null default now()
);

-- RLS: só membros do espaço, e só nas linhas do espaço compartilhado.
do $$
declare
  tbl text;
begin
  foreach tbl in array array['subjects', 'documents', 'semesters', 'academic_planner', 'academic_notices', 'academic_timetables'] loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('drop policy if exists "Users can read their own %s" on public.%I', tbl, tbl);
    execute format('drop policy if exists "Users can create their own %s" on public.%I', tbl, tbl);
    execute format('drop policy if exists "Users can update their own %s" on public.%I', tbl, tbl);
    execute format('drop policy if exists "Users can delete their own %s" on public.%I', tbl, tbl);
    execute format('drop policy if exists "Workspace members manage rows" on public.%I', tbl);
    execute format('create policy "Workspace members manage rows" on public.%I for all to authenticated using (user_id = ''ead61e7c-19bc-462d-8055-90fd9768de26''::uuid and exists(select 1 from public.workspace_members m where m.user_id=(select auth.uid()))) with check (user_id = ''ead61e7c-19bc-462d-8055-90fd9768de26''::uuid and exists(select 1 from public.workspace_members m where m.user_id=(select auth.uid())))', tbl);
  end loop;
end $$;

alter table public.push_subscriptions enable row level security;
drop policy if exists "Users manage own push subscriptions" on public.push_subscriptions;
create policy "Users manage own push subscriptions" on public.push_subscriptions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

grant select, insert, update, delete
  on public.subjects, public.documents, public.semesters,
     public.academic_planner, public.academic_notices,
     public.academic_timetables, public.push_subscriptions
  to authenticated;

-- Armazenamento privado dos arquivos acadêmicos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('academic-files', 'academic-files', false, 52428800, null)
on conflict (id) do update set public = false, file_size_limit = 52428800;
drop policy if exists "Users can read their own academic files" on storage.objects;
drop policy if exists "Users can upload their own academic files" on storage.objects;
drop policy if exists "Users can delete their own academic files" on storage.objects;
drop policy if exists "Users can update their own academic files" on storage.objects;
drop policy if exists "Workspace members access academic files" on storage.objects;
create policy "Workspace members access academic files" on storage.objects
  for all to authenticated
  using (bucket_id = 'academic-files' and exists(select 1 from public.workspace_members m where m.user_id = (select auth.uid())))
  with check (bucket_id = 'academic-files' and exists(select 1 from public.workspace_members m where m.user_id = (select auth.uid())));

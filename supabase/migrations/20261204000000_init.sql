-- KU Compass — initial schema
-- Handbook RAG corpus, curated office directory, and campus walking graph.

create extension if not exists vector with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Handbook RAG
-- ---------------------------------------------------------------------------

create table if not exists public.handbook_documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  version text not null,
  source_file text,
  page_count integer not null default 0,
  chunk_count integer not null default 0,
  embedding_provider text not null default 'local',
  embedding_model text not null default 'ku-compass-hash-384',
  embedding_dim integer not null default 384,
  ingested_at timestamptz not null default now(),
  unique (title, version)
);

create table if not exists public.handbook_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.handbook_documents (id) on delete cascade,
  chunk_index integer not null,
  page_start integer not null,
  page_end integer not null,
  section text,
  content text not null,
  token_count integer not null default 0,
  embedding extensions.vector(384),
  tsv tsvector generated always as (
    to_tsvector('english', coalesce(section, '') || ' ' || content)
  ) stored,
  created_at timestamptz not null default now(),
  unique (document_id, chunk_index)
);

create index if not exists handbook_chunks_document_idx
  on public.handbook_chunks (document_id);

create index if not exists handbook_chunks_embedding_idx
  on public.handbook_chunks using ivfflat (embedding extensions.vector_cosine_ops)
  with (lists = 32);

create index if not exists handbook_chunks_tsv_idx
  on public.handbook_chunks using gin (tsv);

-- ---------------------------------------------------------------------------
-- Offices and campus
-- ---------------------------------------------------------------------------

create table if not exists public.offices (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  short_name text not null,
  category text not null check (category in ('administrative', 'academic', 'service', 'facility')),
  description text not null,
  building text,
  room text,
  phone text,
  email text,
  hours text,
  latitude double precision not null,
  longitude double precision not null,
  accuracy text not null default 'approximate' check (accuracy in ('mapped', 'approximate')),
  keywords text[] not null default '{}',
  services text[] not null default '{}',
  requires_visit boolean not null default false,
  visit_reason text,
  source_page integer,
  is_accessible boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists offices_category_idx on public.offices (category);
create index if not exists offices_keywords_idx on public.offices using gin (keywords);

create table if not exists public.campus_nodes (
  id text primary key,
  name text,
  latitude double precision not null,
  longitude double precision not null,
  kind text not null default 'junction' check (kind in ('junction', 'entrance', 'landmark', 'office', 'building')),
  office_slug text references public.offices (slug) on delete set null,
  is_public boolean not null default true
);

create index if not exists campus_nodes_office_idx on public.campus_nodes (office_slug);
create index if not exists campus_nodes_kind_idx on public.campus_nodes (kind);

create table if not exists public.campus_edges (
  id bigserial primary key,
  from_node text not null references public.campus_nodes (id) on delete cascade,
  to_node text not null references public.campus_nodes (id) on delete cascade,
  distance_m double precision not null check (distance_m > 0),
  bidirectional boolean not null default true,
  unique (from_node, to_node),
  check (from_node <> to_node)
);

create index if not exists campus_edges_from_idx on public.campus_edges (from_node);
create index if not exists campus_edges_to_idx on public.campus_edges (to_node);

create table if not exists public.campus_buildings (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  short_name text,
  category text not null default 'landmark',
  latitude double precision not null,
  longitude double precision not null,
  description text,
  source text not null default 'OpenStreetMap'
);

-- ---------------------------------------------------------------------------
-- Hybrid retrieval
-- ---------------------------------------------------------------------------

create or replace function public.match_handbook_chunks(
  query_embedding extensions.vector(384),
  query_text text,
  match_count integer default 6
)
returns table (
  id uuid,
  page_start integer,
  page_end integer,
  section text,
  content text,
  score double precision,
  vector_score double precision,
  text_score double precision
)
language sql
stable
set search_path = public, extensions
as $$
  with q as (
    -- Build an OR tsquery from the stemmed lexemes of the question.
    -- websearch_to_tsquery() joins terms with AND, which makes ts_rank collapse
    -- to ~0 whenever one word is missing (e.g. "library timings"). OR semantics
    -- reward chunks that match any salient term, which is what hybrid retrieval
    -- wants; the vector score still carries the semantic signal.
    --
    -- Prefix matching (term:*) papers over the English dictionary's own
    -- inconsistency, e.g. "verify" -> 'verifi' but "verification" -> 'verif'.
    -- Dropping the last character of longer lexemes lets both meet at 'verif:*'
    -- without changing the stored tsvector.
    select case
      when coalesce(trim(query_text), '') = '' then null::tsquery
      else (
        select to_tsquery(
          'english',
          string_agg(
            case
              when length(lexeme) > 4
                then quote_literal(left(lexeme, length(lexeme) - 1)) || ':*'
              else quote_literal(lexeme)
            end,
            ' | '
          )
        )
        from unnest(tsvector_to_array(to_tsvector('english', query_text))) as lexeme
      )
    end as tsq
  )
  select
    c.id,
    c.page_start,
    c.page_end,
    c.section,
    c.content,
    (
      0.70 * (1 - (c.embedding <=> query_embedding))
      + 0.30 * least(coalesce(ts_rank(c.tsv, q.tsq), 0) * 4.0, 1.0)
    )::double precision as score,
    (1 - (c.embedding <=> query_embedding))::double precision as vector_score,
    coalesce(ts_rank(c.tsv, q.tsq), 0)::double precision as text_score
  from public.handbook_chunks c
  cross join q
  where c.embedding is not null
  order by score desc
  limit least(greatest(match_count, 1), 20);
$$;

create or replace function public.get_campus_graph()
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'nodes', coalesce((select jsonb_agg(to_jsonb(n) order by n.id) from public.campus_nodes n), '[]'::jsonb),
    'edges', coalesce((select jsonb_agg(to_jsonb(e) order by e.id) from public.campus_edges e), '[]'::jsonb)
  );
$$;

-- ---------------------------------------------------------------------------
-- Access control
-- ---------------------------------------------------------------------------

-- The browser never talks to the database. Enable RLS with no anon policies;
-- the server uses the service-role key, which bypasses RLS.
alter table public.handbook_documents enable row level security;
alter table public.handbook_chunks enable row level security;
alter table public.offices enable row level security;
alter table public.campus_nodes enable row level security;
alter table public.campus_edges enable row level security;
alter table public.campus_buildings enable row level security;

revoke all on public.handbook_documents from anon, authenticated;
revoke all on public.handbook_chunks from anon, authenticated;
revoke all on public.offices from anon, authenticated;
revoke all on public.campus_nodes from anon, authenticated;
revoke all on public.campus_edges from anon, authenticated;
revoke all on public.campus_buildings from anon, authenticated;

-- Cloud projects do not always inherit Supabase's default table privileges, so
-- grant the server-only role explicitly. anon/authenticated stay revoked above
-- and RLS has no policies, so the browser still cannot read these tables.
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

alter default privileges in schema public grant all privileges on tables to service_role;
alter default privileges in schema public grant all privileges on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;

comment on table public.handbook_chunks is 'Page-scoped handbook passages with 384-d embeddings and generated full-text vectors.';
comment on table public.offices is 'Curated University of Karachi office/department directory used for navigation decisions.';
comment on table public.campus_edges is 'Undirected walking graph edges in metres, built from OpenStreetMap.';
comment on function public.match_handbook_chunks is 'Hybrid vector + full-text retrieval over handbook chunks.';

CREATE TABLE IF NOT EXISTS schema_migrations (
  filename text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app_metadata (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY,
  username text NOT NULL UNIQUE,
  display_name text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'operador')),
  password_algorithm text NOT NULL CHECK (password_algorithm = 'pbkdf2-sha256'),
  password_hash text NOT NULL,
  password_salt text NOT NULL,
  password_iterations integer NOT NULL,
  disabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id text PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS access_requests (
  id text PRIMARY KEY,
  username text NOT NULL,
  display_name text NOT NULL,
  status text NOT NULL CHECK (status IN ('pendente', 'aprovado', 'recusado')),
  password_algorithm text NOT NULL CHECK (password_algorithm = 'pbkdf2-sha256'),
  password_hash text NOT NULL,
  password_salt text NOT NULL,
  password_iterations integer NOT NULL,
  requested_at timestamptz NOT NULL,
  reviewed_at timestamptz,
  reviewed_by text,
  rejection_reason text
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id text PRIMARY KEY,
  area text NOT NULL CHECK (area IN ('auth', 'cases', 'users', 'profile', 'backup')),
  action text NOT NULL,
  actor_id text NOT NULL,
  actor_name text NOT NULL,
  actor_role text NOT NULL CHECK (actor_role IN ('admin', 'operador', 'sistema')),
  target_id text,
  target_label text,
  detail text NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS case_folders (
  id text PRIMARY KEY,
  folder_number text NOT NULL UNIQUE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  status text NOT NULL CHECK (
    status IN ('aberto', 'em_andamento', 'aguardando_revisao', 'concluido', 'arquivado', 'suspenso', 'urgente')
  ),
  password_hash text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS case_files (
  id text PRIMARY KEY,
  folder_id text NOT NULL REFERENCES case_folders(id) ON DELETE CASCADE,
  case_number text NOT NULL UNIQUE,
  file_type text NOT NULL CHECK (
    file_type IN (
      'relatorio',
      'relatorio_ocorrencia',
      'relatorio_investigativo',
      'depoimento',
      'laudo',
      'evidencia',
      'registro_evidencia',
      'mandado',
      'anotacao',
      'relatorio_final',
      'ficha_suspeito',
      'ficha_vitima',
      'ficha_testemunha',
      'outro'
    )
  ),
  department text NOT NULL,
  district text NOT NULL,
  date text NOT NULL,
  location text NOT NULL DEFAULT '',
  period text NOT NULL DEFAULT '',
  author text NOT NULL DEFAULT '',
  title text NOT NULL,
  suspect text NOT NULL DEFAULT '',
  involved text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  approved_by text NOT NULL DEFAULT '',
  officers jsonb NOT NULL DEFAULT '[]'::jsonb,
  signature text NOT NULL DEFAULT '',
  file_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS case_people (
  id text PRIMARY KEY,
  file_id text NOT NULL REFERENCES case_files(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0,
  role text NOT NULL CHECK (role IN ('vitima', 'suspeito', 'testemunha', 'oficial', 'perito', 'outro')),
  name text NOT NULL DEFAULT '',
  age text NOT NULL DEFAULT '',
  document text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS timeline_events (
  id text PRIMARY KEY,
  file_id text NOT NULL REFERENCES case_files(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0,
  time text NOT NULL DEFAULT '',
  title text NOT NULL,
  location text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS case_history_entries (
  id text PRIMARY KEY,
  file_id text NOT NULL REFERENCES case_files(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0,
  date timestamptz NOT NULL,
  author text NOT NULL DEFAULT 'Sistema',
  action text NOT NULL,
  detail text NOT NULL
);

CREATE TABLE IF NOT EXISTS case_pages (
  id text PRIMARY KEY,
  file_id text NOT NULL REFERENCES case_files(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS evidences (
  id text PRIMARY KEY,
  page_id text NOT NULL REFERENCES case_pages(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0,
  code text NOT NULL,
  type text NOT NULL CHECK (type IN ('screenshot', 'image', 'link', 'text', 'documento', 'objeto', 'audio', 'video', 'arma', 'digital')),
  status text NOT NULL CHECK (status IN ('pendente', 'armazenada', 'em_analise', 'analisada', 'descartada')),
  content text NOT NULL DEFAULT '',
  label text NOT NULL,
  description text NOT NULL DEFAULT '',
  collection_location text NOT NULL DEFAULT '',
  collected_at text NOT NULL DEFAULT '',
  collected_by text NOT NULL DEFAULT '',
  storage_location text NOT NULL DEFAULT '',
  chain_of_custody text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS access_requests_status_idx ON access_requests(status);
CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS case_files_folder_id_idx ON case_files(folder_id);
CREATE INDEX IF NOT EXISTS case_people_file_id_idx ON case_people(file_id);
CREATE INDEX IF NOT EXISTS timeline_events_file_id_idx ON timeline_events(file_id);
CREATE INDEX IF NOT EXISTS case_history_entries_file_id_idx ON case_history_entries(file_id);
CREATE INDEX IF NOT EXISTS case_pages_file_id_idx ON case_pages(file_id);
CREATE INDEX IF NOT EXISTS evidences_page_id_idx ON evidences(page_id);

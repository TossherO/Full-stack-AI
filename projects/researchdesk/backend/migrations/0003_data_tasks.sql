-- 追加兼容迁移。旧 API 的 mapper 不返回 version；统一触发器覆盖旧/新写入。
ALTER TABLE public.documents ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version > 0);
ALTER TABLE public.notes ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version > 0);
ALTER TABLE public.documents ADD CONSTRAINT documents_id_owner_unique UNIQUE (id,owner_id);
CREATE FUNCTION public.advance_data_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME='documents' THEN
    IF (NEW.id,NEW.owner_id,NEW.created_at) IS DISTINCT FROM (OLD.id,OLD.owner_id,OLD.created_at) THEN
      RAISE EXCEPTION 'document identity is immutable' USING ERRCODE='23514';
    END IF;
  END IF;
  IF TG_TABLE_NAME='notes' THEN
    IF (NEW.id,NEW.document_id,NEW.created_at) IS DISTINCT FROM (OLD.id,OLD.document_id,OLD.created_at) THEN
      RAISE EXCEPTION 'note identity is immutable' USING ERRCODE='23514';
    END IF;
  END IF;
  NEW.version := OLD.version+1; NEW.updated_at := clock_timestamp(); RETURN NEW;
END $$;
CREATE TRIGGER documents_version BEFORE UPDATE ON public.documents FOR EACH ROW EXECUTE FUNCTION public.advance_data_version();
CREATE TRIGGER notes_version BEFORE UPDATE ON public.notes FOR EACH ROW EXECUTE FUNCTION public.advance_data_version();
CREATE INDEX documents_owner_cursor_idx ON public.documents(owner_id,created_at DESC,id DESC);

CREATE TABLE public.processing_tasks (
  id uuid PRIMARY KEY, owner_id uuid NOT NULL, document_id uuid NOT NULL, document_version integer NOT NULL CHECK(document_version>0),
  operation text NOT NULL DEFAULT 'text-statistics' CHECK(operation='text-statistics'),
  processor_version text NOT NULL DEFAULT 'fake-v1' CHECK(processor_version='fake-v1'),
  input_text text NOT NULL CHECK(char_length(input_text)<=8000), input_sha256 text NOT NULL CHECK(input_sha256 ~ '^[a-f0-9]{64}$'),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','running','succeeded','failed')),
  dispatch_state text NOT NULL DEFAULT 'pending' CHECK(dispatch_state IN ('pending','dispatching','dispatched')),
  dispatch_generation integer NOT NULL DEFAULT 1 CHECK(dispatch_generation>0), dispatch_token uuid,
  dispatch_lease_at timestamptz, dispatched_at timestamptz, next_dispatch_at timestamptz NOT NULL DEFAULT now(),
  execution_token bigint NOT NULL DEFAULT 0 CHECK(execution_token BETWEEN 0 AND 9007199254740991), execution_lease_at timestamptz,
  attempt integer NOT NULL DEFAULT 0, max_attempts integer NOT NULL DEFAULT 3 CHECK(max_attempts=3),
  run integer NOT NULL DEFAULT 1 CHECK(run BETWEEN 1 AND 100), next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error jsonb, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK(attempt BETWEEN 0 AND max_attempts),
  CHECK((status='running')=(execution_lease_at IS NOT NULL)),
  CHECK((dispatch_state='dispatching')=(dispatch_lease_at IS NOT NULL AND dispatch_token IS NOT NULL)),
  CHECK(last_error IS NULL OR (jsonb_typeof(last_error)='object' AND last_error->>'code' IN ('PROCESSOR_FAILED','INVALID_OUTPUT','EXECUTION_LEASE_EXPIRED','DISPATCH_UNAVAILABLE') AND char_length(last_error->>'message') BETWEEN 1 AND 200)),
  FOREIGN KEY(document_id,owner_id) REFERENCES public.documents(id,owner_id) ON DELETE RESTRICT,
  UNIQUE(owner_id,document_id,document_version,operation,processor_version), UNIQUE(id,owner_id),
  UNIQUE(id,document_id,document_version,processor_version)
);
CREATE INDEX processing_dispatch_due_idx ON public.processing_tasks(next_dispatch_at,id) WHERE status='pending';
CREATE INDEX processing_execution_lease_idx ON public.processing_tasks(execution_lease_at,id) WHERE status='running';
CREATE FUNCTION public.preserve_task_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.id,NEW.owner_id,NEW.document_id,NEW.document_version,NEW.operation,NEW.processor_version,NEW.input_text,NEW.input_sha256,NEW.created_at)
    IS DISTINCT FROM (OLD.id,OLD.owner_id,OLD.document_id,OLD.document_version,OLD.operation,OLD.processor_version,OLD.input_text,OLD.input_sha256,OLD.created_at) THEN
    RAISE EXCEPTION 'task snapshot is immutable' USING ERRCODE='23514';
  END IF;
  NEW.updated_at := clock_timestamp(); RETURN NEW;
END $$;
CREATE TRIGGER processing_snapshot BEFORE UPDATE ON public.processing_tasks FOR EACH ROW EXECUTE FUNCTION public.preserve_task_snapshot();
CREATE TABLE public.processing_results (
  task_id uuid PRIMARY KEY, document_id uuid NOT NULL, document_version integer NOT NULL,
  processor_version text NOT NULL CHECK(processor_version='fake-v1'), stats jsonb NOT NULL CHECK(jsonb_typeof(stats)='object'),
  completed_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(task_id,document_id,document_version,processor_version)
    REFERENCES public.processing_tasks(id,document_id,document_version,processor_version) ON DELETE RESTRICT
);
-- 少量持久幂等别名；任务业务唯一性与请求唯一性不同，不能只在内存先查后插。
CREATE TABLE public.data_requests (
  owner_id uuid NOT NULL, scope text NOT NULL CHECK(scope='import' OR scope='task' OR scope ~ '^retry:[a-f0-9-]{36}$'),
  request_key text NOT NULL CHECK(request_key ~ '^[A-Za-z0-9_-]{8,80}$'),
  request_hash text NOT NULL CHECK(request_hash ~ '^[a-f0-9]{64}$'), task_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(owner_id,scope,request_key),
  FOREIGN KEY(task_id,owner_id) REFERENCES public.processing_tasks(id,owner_id) ON DELETE RESTRICT
);

-- AI owns independent tables. Never widen the text-statistics/fake-v1 contract.
CREATE TABLE public.ai_source_versions (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
 document_version integer NOT NULL CHECK(document_version>0), implementation text NOT NULL CHECK(implementation IN ('learner','reference')),
 title text NOT NULL, content text NOT NULL CHECK(char_length(content)<=8000), content_hash text NOT NULL CHECK(content_hash ~ '^[a-f0-9]{64}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(owner_id,document_id,document_version,implementation), UNIQUE(id,owner_id)
);
CREATE FUNCTION public.ai_immutable_source() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'AI snapshot is immutable' USING ERRCODE='23514'; END $$;
CREATE TRIGGER ai_source_immutable BEFORE UPDATE ON public.ai_source_versions FOR EACH ROW EXECUTE FUNCTION public.ai_immutable_source();
CREATE TABLE public.ai_chunks (
 id uuid PRIMARY KEY, source_version_id uuid NOT NULL REFERENCES public.ai_source_versions(id) ON DELETE CASCADE,
 strategy text NOT NULL CHECK(strategy IN ('cp400-overlap80-v1','cp600-overlap80-v1')),
 start_offset integer NOT NULL CHECK(start_offset>=0), end_offset integer NOT NULL CHECK(end_offset>start_offset),
 text text NOT NULL CHECK(char_length(text)<=600), embedding double precision[] NOT NULL CHECK(array_length(embedding,1)=32),
 embedding_version text NOT NULL DEFAULT 'mock-v1' CHECK(embedding_version='mock-v1'),
 UNIQUE(source_version_id,strategy,start_offset,end_offset)
);
CREATE TRIGGER ai_chunks_immutable BEFORE UPDATE ON public.ai_chunks FOR EACH ROW EXECUTE FUNCTION public.ai_immutable_source();
CREATE TABLE public.ai_tasks (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 implementation text NOT NULL CHECK(implementation IN ('learner','reference')),
 operation text NOT NULL CHECK(operation IN ('answer','summary','archive_proposal')),
 question text NOT NULL CHECK(char_length(question) BETWEEN 1 AND 1000), config jsonb NOT NULL,
 input_hash text NOT NULL CHECK(input_hash ~ '^[a-f0-9]{64}$'), thread_id text NOT NULL UNIQUE,
 status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','running','waiting_approval','succeeded','failed','cancel_requested','cancelled')),
 phase text NOT NULL DEFAULT 'queued' CHECK(phase IN ('queued','retrieve','generate','validate','approval','return','done')),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0), generation integer NOT NULL DEFAULT 1 CHECK(generation BETWEEN 1 AND 100),
 fence bigint NOT NULL DEFAULT 0 CHECK(fence BETWEEN 0 AND 9007199254740991), cancel_epoch integer NOT NULL DEFAULT 0 CHECK(cancel_epoch>=0),
 run_id uuid, lease_until timestamptz, segment_deadline timestamptz,
 dispatch_state text NOT NULL DEFAULT 'pending' CHECK(dispatch_state IN ('pending','sending','sent')),
 dispatch_token uuid, dispatch_lease timestamptz, dispatch_due timestamptz NOT NULL DEFAULT clock_timestamp(),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 3),
 resume_approval_id uuid, stop_reason text CHECK(stop_reason IN ('ack','deadline_fenced','APPROVAL_REJECTED')),
 error_code text CHECK(error_code ~ '^[A-Z_]{1,60}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 deadline_at timestamptz NOT NULL DEFAULT clock_timestamp()+interval '20 minutes',
 UNIQUE(id,owner_id), CHECK(deadline_at>created_at)
);
CREATE TABLE public.ai_task_sources (
 task_id uuid NOT NULL REFERENCES public.ai_tasks(id) ON DELETE CASCADE,
 source_version_id uuid NOT NULL REFERENCES public.ai_source_versions(id) ON DELETE CASCADE,
 flag_revision integer NOT NULL DEFAULT 0 CHECK(flag_revision>=0), PRIMARY KEY(task_id,source_version_id)
);
CREATE FUNCTION public.ai_task_input_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF ROW(NEW.id,NEW.owner_id,NEW.implementation,NEW.operation,NEW.question,NEW.config,NEW.input_hash,NEW.thread_id,NEW.created_at,NEW.deadline_at)
 IS DISTINCT FROM ROW(OLD.id,OLD.owner_id,OLD.implementation,OLD.operation,OLD.question,OLD.config,OLD.input_hash,OLD.thread_id,OLD.created_at,OLD.deadline_at)
 THEN RAISE EXCEPTION 'AI task input is immutable' USING ERRCODE='23514'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER ai_task_input_guard BEFORE UPDATE ON public.ai_tasks FOR EACH ROW EXECUTE FUNCTION public.ai_task_input_immutable();
CREATE FUNCTION public.ai_task_source_owner_guard() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.ai_tasks t JOIN public.ai_source_versions s ON s.owner_id=t.owner_id AND s.implementation=t.implementation WHERE t.id=NEW.task_id AND s.id=NEW.source_version_id)
 THEN RAISE EXCEPTION 'AI source owner mismatch' USING ERRCODE='23514'; END IF; RETURN NEW;
END $$;
CREATE TRIGGER ai_task_source_guard BEFORE INSERT OR UPDATE ON public.ai_task_sources FOR EACH ROW EXECUTE FUNCTION public.ai_task_source_owner_guard();
CREATE TABLE public.ai_requests (
 owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE, implementation text NOT NULL,
 request_key text NOT NULL CHECK(length(request_key) BETWEEN 8 AND 80), request_hash text NOT NULL CHECK(request_hash ~ '^[a-f0-9]{64}$'),
 task_id uuid NOT NULL REFERENCES public.ai_tasks(id) ON DELETE CASCADE,
 PRIMARY KEY(owner_id,implementation,request_key)
);
CREATE TABLE public.ai_results (
 task_id uuid PRIMARY KEY REFERENCES public.ai_tasks(id) ON DELETE CASCADE,
 run_id uuid NOT NULL, output jsonb NOT NULL, usage jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE public.ai_approvals (
 id uuid PRIMARY KEY, task_id uuid NOT NULL UNIQUE REFERENCES public.ai_tasks(id) ON DELETE CASCADE,
 owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0), action text NOT NULL CHECK(action='archive_ai_documents'),
 targets jsonb NOT NULL CHECK(jsonb_array_length(targets) BETWEEN 1 AND 5), rationale text NOT NULL CHECK(char_length(rationale)<=1000),
 action_hash text NOT NULL CHECK(action_hash ~ '^[a-f0-9]{64}$'), expires_at timestamptz NOT NULL,
 decision text CHECK(decision IN ('approve','reject')), decided_at timestamptz, executed_at timestamptz,
 UNIQUE(id,task_id)
);
ALTER TABLE public.ai_tasks ADD CONSTRAINT ai_task_resume_approval_fk FOREIGN KEY(resume_approval_id,id) REFERENCES public.ai_approvals(id,task_id) DEFERRABLE INITIALLY DEFERRED;
CREATE TABLE public.ai_document_flags (
 document_id uuid PRIMARY KEY REFERENCES public.documents(id) ON DELETE CASCADE,
 owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 archived boolean NOT NULL DEFAULT false, revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 approval_id uuid NOT NULL REFERENCES public.ai_approvals(id), updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE public.ai_call_reservations (
 id uuid PRIMARY KEY, task_id uuid NOT NULL REFERENCES public.ai_tasks(id) ON DELETE CASCADE,
 run_id uuid NOT NULL, generation integer NOT NULL, fence bigint NOT NULL, call_id uuid NOT NULL UNIQUE,
 input_hash text NOT NULL CHECK(input_hash ~ '^[a-f0-9]{64}$'), kind text NOT NULL CHECK(kind='generation'),
 max_output_tokens integer NOT NULL CHECK(max_output_tokens=1024), reserved_cost_micros bigint NOT NULL DEFAULT 0 CHECK(reserved_cost_micros>=0),
 status text NOT NULL DEFAULT 'reserved' CHECK(status IN ('reserved','used','unknown')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), settled_at timestamptz
);
CREATE INDEX ai_tasks_dispatch_idx ON public.ai_tasks(implementation,dispatch_due) WHERE status='queued';
CREATE INDEX ai_tasks_recovery_idx ON public.ai_tasks(implementation,lease_until) WHERE status IN ('running','cancel_requested');
CREATE INDEX ai_tasks_owner_idx ON public.ai_tasks(owner_id,implementation,created_at DESC);
CREATE INDEX ai_chunks_source_idx ON public.ai_chunks(source_version_id,strategy);

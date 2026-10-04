-- 独立编写的现代 PostgreSQL schema，与 connect-pg-simple 10 的字段契约兼容。
-- 不照搬旧版 WITH (OIDS=FALSE)，也不让 store 在运行时自动建表。
CREATE TABLE public.session (
  sid varchar PRIMARY KEY,
  sess json NOT NULL,
  expire timestamp(6) NOT NULL
);
CREATE INDEX session_expire_idx ON public.session(expire);

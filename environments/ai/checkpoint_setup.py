"""独立初始化入口：只接收明确setup/runtime凭据，服务runtime从不调用此脚本。"""
import asyncio
import os

import psycopg
from psycopg.rows import dict_row
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver


async def main():
    target = os.environ["AI_ENV"]
    mode = os.environ["AI_IMPLEMENTATION"]
    assert target in {"dev", "test"} and mode in {"learner", "reference"}
    schema = f"ai_checkpoint_{mode}"
    options = f"-c search_path={schema},pg_catalog -c statement_timeout=5000 -c lock_timeout=1000"
    async with await psycopg.AsyncConnection.connect(os.environ["AI_SETUP_DSN"], autocommit=True, row_factory=dict_row, options=options) as connection:
        async with connection.cursor() as cur:
            await cur.execute("SELECT project,target,implementation FROM ai_environment")
            assert await cur.fetchone() == {"project": "fullstack-ai/researchdesk/ai/v1", "target": target, "implementation": mode}
        await AsyncPostgresSaver(connection).setup()
        async with connection.cursor() as cur:
            await cur.execute("""CREATE TABLE IF NOT EXISTS ai_call_consumptions (
                call_id uuid PRIMARY KEY, reservation_id uuid UNIQUE NOT NULL,
                run_id uuid NOT NULL, task_id uuid NOT NULL,
                input_hash text NOT NULL CHECK (input_hash ~ '^[a-f0-9]{64}$'),
                started_at timestamptz NOT NULL DEFAULT now()
            )""")
            role = f"researchdesk_{target}_ai_{mode}"
            # 标识符仅由封闭枚举构造；无用户SQL、公共schema回退或未知表授权。
            await cur.execute(psycopg.sql.SQL("REVOKE ALL ON ALL TABLES IN SCHEMA {} FROM {}").format(psycopg.sql.Identifier(schema), psycopg.sql.Identifier(role)))
            for name in ["checkpoints", "checkpoint_blobs", "checkpoint_writes"]:
                await cur.execute(psycopg.sql.SQL("GRANT SELECT,INSERT,UPDATE,DELETE ON {}.{} TO {}").format(psycopg.sql.Identifier(schema), psycopg.sql.Identifier(name), psycopg.sql.Identifier(role)))
            for name in ["ai_environment", "checkpoint_migrations"]:
                await cur.execute(psycopg.sql.SQL("GRANT SELECT ON {}.{} TO {}").format(psycopg.sql.Identifier(schema), psycopg.sql.Identifier(name), psycopg.sql.Identifier(role)))
            await cur.execute(psycopg.sql.SQL("GRANT SELECT,INSERT ON {}.ai_call_consumptions TO {}").format(psycopg.sql.Identifier(schema), psycopg.sql.Identifier(role)))
    async with await psycopg.AsyncConnection.connect(os.environ["AI_RUNTIME_DSN"], autocommit=True, row_factory=dict_row, options=options) as connection:
        async with connection.cursor() as cur:
            await cur.execute("SELECT current_database() AS db,current_user AS role,current_schema() AS schema")
            assert await cur.fetchone() == {"db": f"researchdesk_{target}", "role": f"researchdesk_{target}_ai_{mode}", "schema": schema}
            await cur.execute("SELECT project,target,implementation FROM ai_environment")
            assert (await cur.fetchone())["project"] == "fullstack-ai/researchdesk/ai/v1"
            await cur.execute("SELECT has_schema_privilege(current_user,%s,'CREATE') AS ddl", [schema])
            assert not (await cur.fetchone())["ddl"]
            for sql in ["SELECT 1 FROM public.users LIMIT 1", "SELECT 1 FROM public.session LIMIT 1", "CREATE TABLE unauthorized_test(id int)"]:
                try:
                    await cur.execute(sql)
                except psycopg.errors.InsufficientPrivilege:
                    continue
                raise AssertionError("runtime权限过宽")
    print(f"checkpoint {target}/{mode}: setup、schema隔离、runtime负权限通过")


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except Exception:
        # 不将带DSN/密码/SQL参数的异常输出到公共终端。
        print("checkpoint初始化失败，未输出私有异常；检查明确目标/依赖/角色。")
        raise SystemExit(1)

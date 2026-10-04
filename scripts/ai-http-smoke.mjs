import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomUUID, createHash } from 'node:crypto';
import { parseEnv } from 'node:util';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { root, control, identity, privateFile } from '../environments/ai/native-ai-control.mjs';

// 制作方真实HTTP/PG/Redis冒烟；只使用本次owner/thread/队列，不reset整库。
// 不是浏览器自动化，也不把fake答案当作真实模型质量证据。
const recovery = process.argv.slice(2).join(' ') === '--recovery';
if (process.argv.length !== 2 && !recovery) throw new Error('仅允许可选--recovery；目标固定test/reference，不接受数据库/目录参数');
const backend = resolve(root, 'projects/researchdesk/backend'), frontend = resolve(root, 'projects/researchdesk/frontend');
const mod = name => import(pathToFileURL(resolve(backend, 'dist/src', name)).href);
const { createPool } = await mod('infrastructure/database.js');
const { assertTestDatabase } = await mod('infrastructure/migrations.js');
const { loadAiEnvironment } = await mod('ai/infrastructure/runtime.js');
const { ReferenceAiRepository } = await mod('ai/reference/repository.js');
const { createAiProducer, createAiWorker } = await mod('ai/infrastructure/queue.js');
const { dispatchAiOnce } = await mod('ai/dispatcher.js');
const { executeAiTask } = await mod('ai/worker.js');
const { PythonAiClient } = await mod('ai/infrastructure/client.js');
const { defaultConfig } = await mod('ai/contracts/index.js');
const { createAiRouter } = await mod('ai/router.js');
const { createDataRouter } = await mod('data/router.js');
const { ReferenceDataRepository } = await mod('data/reference/repository.js');
const { PgRepository } = await mod('reference/pg-repository.js');
const { createApp } = await mod('app.js');
const { hashPassword } = await mod('infrastructure/password.js');
const env = await loadAiEnvironment('test', 'reference');
const backendCfg = parseEnv(readFileSync(resolve(root, 'environments/backend/.env.test'), 'utf8'));
const setupFile = resolve(root, 'environments/ai/.setup.test'); privateFile(setupFile);
const setupCfg = parseEnv(readFileSync(setupFile, 'utf8'));
assert.equal(setupCfg.AI_ENV, 'test'); assert.equal(setupCfg.AI_PROJECT, 'fullstack-ai/researchdesk/ai/v1');
const pool = createPool(env.databaseUrl), admin = createPool(backendCfg.MIGRATION_DATABASE_URL);
const setup = createPool(setupCfg.AI_SETUP_DSN_REFERENCE);
const owners = [randomUUID(), randomUUID()], documentId = randomUUID(), secondDocument = randomUUID();
const username = `smoke-ai-${randomUUID().slice(0,12)}`, password = 'Synthetic-AI-Smoke-2026!';
const repo = new ReferenceAiRepository(pool, 'reference', 'test', owners[0]);
const ai = new PythonAiClient(env.aiBaseUrl, env.aiSecret, 'test', 'reference');
const queueName = `test-ai-${randomUUID()}`;
const abortWork = new AbortController(), executions = new Set(), children = new Set();
let producer, worker, appRuntime, streams, server, ownPython = false, fixtures = false, before;
let recoveryDiagnostic;
const delay = ms => new Promise(done => setTimeout(done, ms));
async function eventually(check, ms = 20000) { const end = Date.now()+ms; while(Date.now()<end){if(await check())return;await delay(70);}throw new Error('有界等待失败'); }
const accepted = [], stages = [], checks = [];
function pass(name) { checks.push(name); console.info(`PASS ${name}`); }
function startVite(preview=false) {
  const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', ...(preview?['preview']:[]), '--host','127.0.0.1'], {
    cwd: frontend, env: { PATH: process.env.PATH, LANG:'C.UTF-8', VITE_BACKEND_MODE:'reference' }, stdio:['ignore','pipe','pipe'],
  });
  child.output=''; child.stdout.on('data',data=>{child.output=(child.output+data).slice(-1000);}); child.stderr.on('data',()=>{});
  child.done=new Promise(done=>{child.once('exit',done);child.once('error',done);});children.add(child);return child;
}
function startBarrierWorker(stage) {
  const child=spawn(process.execPath,['dist/src/ai/worker.js','--reference','--test-env'],{
    cwd:backend,env:{PATH:process.env.PATH,LANG:'C.UTF-8',AI_TEST_SCOPE_OWNER:owners[0],AI_TEST_QUEUE_NAME:queueName,AI_TEST_CHECKPOINT:stage},stdio:['ignore','pipe','pipe','ipc'],
  });
  child.messages=[];child.stdout.on('data',()=>{});child.stderr.on('data',()=>{});child.on('message',m=>child.messages.push(m));
  child.done=new Promise(done=>{child.once('exit',done);child.once('error',done);});children.add(child);return child;
}
async function crashChild(child){
  assert.equal(children.has(child),true);assert.equal(child.exitCode,null);child.kill('SIGKILL');
  let timer;try{await Promise.race([child.done,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('自建worker SIGKILL未退出')),5000);})]);}
  finally{clearTimeout(timer);children.delete(child);}
}
async function stopChild(child) {
  if(!child)return;
  if(child.exitCode===null&&child.signalCode===null)child.kill('SIGTERM');
  let timer;try{await Promise.race([child.done,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('自建Vite未退出')),6000);})]);}
  finally{clearTimeout(timer);children.delete(child);}
}
async function publicSnapshot() {
  // 全部旧数据仅在内存比较摘要；不打印正文、hash、session或用户信息。
  const result=await admin.query(`SELECT
    (SELECT coalesce(jsonb_agg(to_jsonb(u) ORDER BY id),'[]') FROM users u WHERE NOT(id=ANY($1::uuid[]))) AS users,
    (SELECT coalesce(jsonb_agg(to_jsonb(d) ORDER BY id),'[]') FROM documents d WHERE NOT(owner_id=ANY($1::uuid[]))) AS documents,
    (SELECT coalesce(jsonb_agg(to_jsonb(n) ORDER BY n.id),'[]') FROM notes n JOIN documents d ON d.id=n.document_id WHERE NOT(d.owner_id=ANY($1::uuid[]))) AS notes,
    (SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY sid),'[]') FROM session s WHERE NOT(coalesce(sess->'passport'->>'user','')=ANY($2::text[]))) AS sessions,
    (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY id),'[]') FROM ai_tasks t WHERE NOT(owner_id=ANY($1::uuid[]))) AS tasks`,[owners,owners]);
  return Object.fromEntries(Object.entries(result.rows[0]).map(([table,rows])=>[table,{count:rows.length,hash:createHash('sha256').update(JSON.stringify(rows)).digest('hex')}]));
}
function browserClient(base) {
  let cookie='', token='';
  return {
    async request(path,method='GET',body,key,origin=base) {
      const headers={Cookie:cookie};if(method!=='GET'){headers.Origin=origin;headers['X-CSRF-Token']=token;}
      if(body!==undefined)headers['Content-Type']='application/json';if(key)headers['Idempotency-Key']=key;
      const response=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(6000)});
      const cookies=response.headers.getSetCookie();if(cookies.length)cookie=cookies.map(s=>s.split(';')[0]).join('; ');
      const value=response.status===204?null:await response.json();if(value?.csrfToken)token=value.csrfToken;
      return {status:response.status,value};
    },
    events(taskId,signal){return fetch(`${base}/api/ai/v1/tasks/${taskId}/events`,{headers:{Cookie:cookie},signal});},
  };
}
const browser=browserClient('http://127.0.0.1:5173'), foreign=browserClient('http://127.0.0.1:5173');
async function login(client,name) {assert.equal((await client.request('/api/auth/csrf')).status,200);assert.equal((await client.request('/api/auth/login','POST',{username:name,password})).status,200);}
async function make(operation='answer',fault='none',sources=[{documentId,expectedVersion:1}],client=browser) {
  const input={operation,question:'检索之前如何处理权限？',sources,config:{...defaultConfig,fault}};
  const key=`smoke_${randomUUID()}`,res=await client.request('/api/ai/v1/tasks','POST',input,key);
  assert.equal(res.status,202);accepted.push(res.value.taskId);return {id:res.value.taskId,input,key};
}
async function dispatch() {return dispatchAiOnce(repo,c=>producer.queue.add('ai-task',{taskId:c.taskId,generation:c.generation},{jobId:c.jobId}));}
async function status(id){return (await browser.request(`/api/ai/v1/tasks/${id}`)).value;}
async function finish(id,expected='succeeded'){await eventually(async()=>{const t=await status(id);if(t.status==='failed'&&expected!=='failed')throw new Error(`任务失败(${t.error?.code??'unknown'})`);return t.status===expected;});}
async function beginApp(origin) {
  streams=createAiRouter(repo);appRuntime=createApp({repository:new PgRepository(pool),pool,stage:'pg',implementation:'reference',sessionSecret:env.sessionSecret,appOrigin:origin,dummyHash:await hashPassword(password),dataRouter:createDataRouter(new ReferenceDataRepository(pool)),aiRouter:streams.router});
  server=await new Promise((done,reject)=>{const s=appRuntime.app.listen(3001,'127.0.0.1',()=>done(s));s.once('error',reject);});
}
async function closeApp(){streams?.closeAiStreams();if(server){server.closeAllConnections();await new Promise(done=>server.close(done));server=undefined;}await appRuntime?.close();}
try {
  await assertTestDatabase(admin);before=await publicSnapshot();
  const instance=identity('test','reference');
  // 若实例目录存在，status会严格核验PID；绝不接管运行中的服务。
  const {existsSync}=await import('node:fs');
  if(existsSync(instance.directory)){assert.equal((await control('status','test','reference')).running,false,'test AI正在运行，拒绝接管');}
  await control('start','test','reference');ownPython=true;
  const hash=await hashPassword(password);
  await admin.query('INSERT INTO users(id,username,password_hash) VALUES($1,$2,$3),($4,$5,$3)',[owners[0],username,hash,owners[1],`${username}-other`]);fixtures=true;
  await pool.query('INSERT INTO documents(id,owner_id,title,source_url,content) VALUES($1,$2,$3,$4,$5),($6,$2,$7,$4,$8)',[documentId,owners[0],'中文权限样本','https://example.invalid/ai-smoke','检索之前先过滤本人资料权限，再进行候选排序。原文😀\r\n保留换行与版本。',secondDocument,'第二份样本','资料版本与审批建议绑定，不能删除原文。']);
  producer=await createAiProducer(env.queueUrl,'test','reference',queueName);
  worker=await createAiWorker(env.queueUrl,'test','reference',job=>{
    const p=executeAiTask(repo,ai,job.data,{signal:abortWork.signal});executions.add(p);return p.finally(()=>executions.delete(p));
  },{name:queueName});void worker.worker.run().catch(()=>{});
  await beginApp('http://127.0.0.1:5173');
  const vite=startVite();await eventually(async()=>{if(vite.exitCode!==null)throw new Error('自建Vite启动失败');if(!vite.output.includes(':5173/'))return false;try{return(await fetch('http://127.0.0.1:5173/ai-reference.html')).ok;}catch{return false;}});
  await login(browser,username);await login(foreign,`${username}-other`);
  assert.equal((await browser.request('/api/data/v1/documents')).value.items.length,2);
  pass('真实Vite→Node会话/CSRF/旧资料读取');
  const t=await make();
  assert.equal((await browser.request('/api/ai/v1/tasks','POST',t.input,t.key)).value.taskId,t.id);
  assert.equal((await browser.request('/api/ai/v1/tasks','POST',{...t.input,question:'不同问题'},t.key)).status,409);
  assert.equal((await foreign.request(`/api/ai/v1/tasks/${t.id}`)).status,404);
  const streamAbort=new AbortController(), stream=await browser.events(t.id,streamAbort.signal);assert.equal(stream.status,200);
  const reading=(async()=>{const reader=stream.body.getReader();let buffer='';try{while(true){const r=await reader.read();if(r.done)break;buffer+=new TextDecoder().decode(r.value);let at;while((at=buffer.indexOf('\n\n'))>=0){const frame=buffer.slice(0,at);buffer=buffer.slice(at+2);const data=frame.match(/^data: (.+)$/m);if(data){const task=JSON.parse(data[1]);if(task.id===t.id)stages.push(task);}}}}finally{reader.releaseLock();}})();
  await dispatch();await finish(t.id);await reading;
  assert.ok(new Set(stages.map(s=>s.phase)).size>=3,'真实阶段至少3种');assert.ok(stages.every((s,i)=>!i||s.revision>stages[i-1].revision));
  const result=(await browser.request(`/api/ai/v1/tasks/${t.id}/result`)).value;assert.equal(result.usage.costMicros,0);assert.equal(result.usage.costStatus,'fake');assert.ok(result.output.citations.length);
  const citation=result.output.citations[0],source=(await browser.request(`/api/ai/v1/sources/${citation.sourceVersionId}`)).value;
  assert.equal([...source.content].slice(citation.start,citation.end).join(''),citation.quote);assert.equal((await foreign.request(`/api/ai/v1/sources/${citation.sourceVersionId}`)).status,404);
  pass('真实队列→Node→Python→PG→SSE增量/幂等/原文引用/费用0');
  const summary=await make('summary','none',[{documentId,expectedVersion:1},{documentId:secondDocument,expectedVersion:1}]);await dispatch();await finish(summary.id);
  assert.equal(new Set((await browser.request(`/api/ai/v1/tasks/${summary.id}/result`)).value.output.citations.map(c=>c.documentId)).size,2);pass('有界摘要覆盖每份选择资料');
  const cancel=await make('answer','slow');await dispatch();await eventually(async()=>(await status(cancel.id)).phase==='generate');
  assert.equal((await browser.request(`/api/ai/v1/tasks/${cancel.id}/cancel`,'POST',{})).value.status,'cancel_requested');await finish(cancel.id,'cancelled');assert.equal((await status(cancel.id)).stopReason,'ack');
  assert.equal((await pool.query('SELECT count(*)::int n FROM ai_results WHERE task_id=$1',[cancel.id])).rows[0].n,0);pass('运行中取消：持久请求→Python停止ACK→禁止结果');
  const fail=await make('answer','fabricated-citation');await dispatch();await finish(fail.id,'failed');assert.equal((await pool.query('SELECT count(*)::int n FROM ai_results WHERE task_id=$1',[fail.id])).rows[0].n,0);pass('伪造引用失败关闭且不提交结果');
  const archive=await make('archive_proposal');await dispatch();await finish(archive.id,'waiting_approval');const ticket=(await browser.request(`/api/ai/v1/tasks/${archive.id}/approval`)).value;
  assert.equal((await pool.query('SELECT count(*)::int n FROM ai_document_flags WHERE document_id=$1',[documentId])).rows[0].n,0);
  const approval={approvalId:ticket.id,expectedRevision:ticket.revision,decision:'approve'};assert.equal((await browser.request(`/api/ai/v1/tasks/${archive.id}/approval`,'POST',approval)).value.generation,2);await dispatch();await finish(archive.id);
  assert.equal((await browser.request(`/api/ai/v1/tasks/${archive.id}/approval`,'POST',approval)).status,200);
  assert.equal((await pool.query('SELECT revision FROM ai_document_flags WHERE document_id=$1',[documentId])).rows[0].revision,1);
  assert.equal((await pool.query('SELECT count(*)::int n FROM ai_call_reservations WHERE task_id=$1',[archive.id])).rows[0].n,1);
  assert.equal((await browser.request('/api/data/v1/documents')).value.items.length,2);pass('审批持久暂停→新generation恢复→归档一次，旧资料不删除');
  const disconnect=await make('answer','none',[{documentId:secondDocument,expectedVersion:1}]);const abandon=new AbortController();const s=await browser.events(disconnect.id,abandon.signal);await s.body.getReader().read();abandon.abort();await dispatch();await finish(disconnect.id);pass('订阅断开不取消任务');
  if(recovery){
    // 等阻塞pop清退，不能pause(true)后让旧worker抢走故障任务。
    await worker.worker.pause(false);await Promise.allSettled([...executions]);
    for(const stage of ['claimed','phase-approval','before-result']){
      const crashTask=await make(stage==='phase-approval'?'archive_proposal':'answer','none',[{documentId:secondDocument,expectedVersion:1}]);
      console.info(`RECOVERY ${stage}: awaiting child checkpoint`);
      const child=startBarrierWorker(stage);await dispatch();
      recoveryDiagnostic={stage,taskId:crashTask.id,child};
      await eventually(async()=>{if(child.exitCode!==null||child.signalCode!==null)throw new Error('自建barrier worker提前退出');return child.messages.some(m=>m.type==='checkpoint'&&m.stage===stage&&m.taskId===crashTask.id);});
      await crashChild(child);
      console.info(`RECOVERY ${stage}: own worker killed`);
      // 只推进自建task的失租时间，避免每个实验空等15秒；实际SIGKILL保留。
      await pool.query("UPDATE ai_tasks SET lease_until=clock_timestamp()-interval '1 second' WHERE id=$1 AND owner_id=$2",[crashTask.id,owners[0]]);
      await repo.recover();assert.equal((await status(crashTask.id)).generation,2);
      await worker.worker.resume();await dispatch();
      console.info(`RECOVERY ${stage}: generation2 dispatched`);
      if(stage==='phase-approval'){
        await finish(crashTask.id,'waiting_approval');const approval=(await browser.request(`/api/ai/v1/tasks/${crashTask.id}/approval`)).value;
        assert.equal((await pool.query('SELECT count(*)::int n FROM ai_call_reservations WHERE task_id=$1',[crashTask.id])).rows[0].n,1);
        await browser.request(`/api/ai/v1/tasks/${crashTask.id}/approval`,'POST',{approvalId:approval.id,expectedRevision:approval.revision,decision:'reject'});await finish(crashTask.id,'cancelled');
      }else{
        await finish(crashTask.id);assert.equal((await pool.query('SELECT count(*)::int n FROM ai_results WHERE task_id=$1',[crashTask.id])).rows[0].n,1);
        if(stage==='before-result')assert.equal((await pool.query('SELECT count(*)::int n FROM ai_call_reservations WHERE task_id=$1',[crashTask.id])).rows[0].n,1);
      }
      await worker.worker.pause(false);await Promise.allSettled([...executions]);pass(`真实worker SIGKILL(${stage})→新generation恢复，不重做已持久生成`);
      recoveryDiagnostic=undefined;
    }
    await worker.worker.resume();
  }
  const waiting=await make('answer','none',[{documentId:secondDocument,expectedVersion:1}]);const lost=await browser.events(waiting.id);const lostText=lost.text();assert.equal((await browser.request('/api/auth/logout','POST')).status,204);assert.match(await lostText,/SESSION_EXPIRED/);assert.equal((await browser.request(`/api/ai/v1/tasks/${waiting.id}`)).status,401);await repo.cancelTask(owners[0],waiting.id);pass('退出撤销持久会话并关闭SSE');
  await stopChild(vite);await closeApp();await beginApp('http://127.0.0.1:4173');
  const preview=startVite(true);await eventually(async()=>{if(preview.exitCode!==null)throw new Error('自建preview启动失败');if(!preview.output.includes(':4173/'))return false;try{return(await fetch('http://127.0.0.1:4173/ai-reference.html')).ok;}catch{return false;}});
  const previewBrowser=browserClient('http://127.0.0.1:4173');await login(previewBrowser,username);
  const last=await make('answer','none',[{documentId:secondDocument,expectedVersion:1}],previewBrowser);assert.equal((await previewBrowser.request(`/api/ai/v1/tasks/${last.id}/cancel`,'POST',{})).status,200);assert.equal((await previewBrowser.request('/api/ai/v1/tasks','POST',last.input,`wrong_${randomUUID()}`,'http://127.0.0.1:5173')).status,403);await previewBrowser.request('/api/auth/logout','POST');await stopChild(preview);pass('4173构建预览代理/正确Origin写入/错误Origin403');
  console.info(JSON.stringify({mode:'fake',checks:checks.length,stages:[...new Set(stages.map(s=>s.phase))],realModelCalls:0}));
} catch(error) {
  if(recoveryDiagnostic){const d=recoveryDiagnostic,t=await repo.getTask(owners[0],d.taskId);console.info(JSON.stringify({diagnostic:'recovery',stage:d.stage,task:t&&{status:t.status,phase:t.phase,generation:t.generation},messages:d.child.messages.map(m=>({type:m.type,stage:m.stage})),queue:await producer.queue.getJobCounts('wait','active','failed','completed')}));}
  // assert错误仅含合成数据；不输出错误对象/响应体/stack或私有URL。
  console.error(`AI真实HTTP验收失败：${error instanceof assert.AssertionError?'断言不符':String(error.message).replace(/postgresql:\/\/\S+/g,'[redacted]')}`);process.exitCode=1;
} finally {
  abortWork.abort();await worker?.worker.pause(true).catch(()=>{});await Promise.allSettled([...executions]);await worker?.close();await closeApp();
  for(const child of [...children])await stopChild(child);
  if(ownPython)await control('stop','test','reference');
  // force仅用于本次随机队列中被SIGKILL留下的active锁；全部本轮worker已经停止。
  // 队列名/前缀由test-only工厂校验；不能接受外部给定名称或清全Redis。
  if(producer){await producer.queue.obliterate({force:recovery});await producer.close();}
  if(fixtures){
    const threads=(await admin.query('SELECT thread_id FROM ai_tasks WHERE owner_id=ANY($1::uuid[])',[owners])).rows.map(r=>r.thread_id);
    await setup.query('BEGIN');
    try{
      await setup.query('DELETE FROM ai_call_consumptions WHERE task_id=ANY($1::uuid[])',[accepted]);
      for(const table of ['checkpoint_writes','checkpoint_blobs','checkpoints'])await setup.query(`DELETE FROM ${table} WHERE thread_id=ANY($1::text[])`,[threads]);
      await setup.query('COMMIT');
    }catch(error){await setup.query('ROLLBACK');throw error;}
    await admin.query('BEGIN');
    try{
      await admin.query("DELETE FROM session WHERE sess->'passport'->>'user'=ANY($1::text[])",[owners]);
      await admin.query('DELETE FROM ai_document_flags WHERE owner_id=ANY($1::uuid[])',[owners]);
      await admin.query('UPDATE ai_tasks SET resume_approval_id=NULL WHERE owner_id=ANY($1::uuid[])',[owners]);
      await admin.query('DELETE FROM ai_approvals WHERE owner_id=ANY($1::uuid[])',[owners]);
      await admin.query('DELETE FROM ai_tasks WHERE owner_id=ANY($1::uuid[])',[owners]);
      await admin.query('DELETE FROM documents WHERE owner_id=ANY($1::uuid[])',[owners]);
      await admin.query('DELETE FROM users WHERE id=ANY($1::uuid[])',[owners]);await admin.query('COMMIT');
    }catch(error){await admin.query('ROLLBACK');throw error;}
  }
  if(before){const after=await publicSnapshot(),changed=Object.keys(before).filter(table=>after[table].hash!==before[table].hash);
    if(changed.length){console.error(JSON.stringify({preservation:'FAILED',tables:changed.map(table=>({table,beforeCount:before[table].count,afterCount:after[table].count}))}));process.exitCode=1;}
    else console.info('PASS 精确UUID清理，原有test业务/会话/AI任务摘要保持不变');
  }
  await Promise.all([setup.end(),admin.end(),pool.end()]);
}

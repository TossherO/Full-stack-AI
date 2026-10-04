import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { root, aiPython, environmentCheck } from '../environments/ai/native-ai-control.mjs';

// 每次新建合成报告，不覆盖首轮失败或以holdout结果自动调参。
const args=process.argv.slice(2);
const allowed=new Set(['--mode','--split','--output']), values={mode:'fake',split:'all',output:`fake-${new Date().toISOString().replace(/[-:.]/g,'')}-${randomUUID().slice(0,8)}.json`};
for(let i=0;i<args.length;i+=2){if(!allowed.has(args[i])||!args[i+1])throw new Error('仅支持--mode/--split/--output');values[args[i].slice(2)]=args[i+1];}
if(values.mode!=='fake')throw new Error('真实适配器未安装或授权；不会调用模型、下载权重或产生费用');
if(!['all','development','holdout'].includes(values.split)||!/^fake-[A-Za-z0-9_-]+\.json$/.test(values.output))throw new Error('评测split/新报告文件名不符');
environmentCheck();
const result=spawnSync(aiPython,['-m','researchdesk_ai.evaluate','--mode','fake','--split',values.split,'--output',values.output],{
 cwd:resolve(root,'projects/researchdesk/ai-service'),env:{PATH:process.env.PATH,LANG:'C.UTF-8',PYTHONPATH:resolve(root,'projects/researchdesk/ai-service/src')},stdio:'inherit',timeout:20000,
});
process.exitCode=result.status??1;

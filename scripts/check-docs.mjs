// Whole-course documentation check. Not an application-only R2/runtime gate.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const docs=['00-setup-and-method','01-frontend','02-backend','03-data-and-concurrency','04-ai-engineering','05-testing-delivery-operations','06-capstone-and-career','researchdesk','templates','sources','verification','development-history'].map(s=>`docs/${s}.md`);
const sourceNotes=['resources/ops/upstream/README.md','resources/ai/upstream/README.md',...['mdn-events','react-zh','wangdoc-typescript'].map(s=>`resources/frontend/upstream-examples/${s}/UPSTREAM.md`)];
const files=['README.md',...docs,...sourceNotes];
const problems=[];
const slug=s=>s.replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/[`*_]/g,'').toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu,'').trim().replace(/\s/g,'-');
function inspect(file) {
  const source=fs.readFileSync(path.join(root,file),'utf8');
  const anchors=new Set(), explicit=new Set(), counts=new Map(), links=[];
  let fence=null;
  const lines=source.split('\n');
  for(let i=0;i<lines.length;i++) {
    const line=lines[i];
    const marker=line.match(/^\s*(`{3,}|~{3,})/);
    if(marker) {
      if(!fence) fence={character:marker[1][0],length:marker[1].length};
      else if(marker[1][0]===fence.character && marker[1].length>=fence.length) fence=null;
      continue;
    }
    if(fence) continue;
    for(const m of line.matchAll(/<a\s+id="([^"]+)"\s*>/g)) {
      if(explicit.has(m[1])) problems.push(`${file}:${i+1} duplicate explicit anchor ${m[1]}`);
      explicit.add(m[1]); anchors.add(m[1]);
    }
    const heading=line.match(/^#{1,6}\s+(.+)$/);
    if(heading) {
      const base=slug(heading[1]), n=counts.get(base)||0;
      counts.set(base,n+1); anchors.add(base+(n?`-${n}`:''));
      if(i>0 && lines[i-1].trim()) problems.push(`${file}:${i+1} heading needs preceding blank line`);
      if(i+1<lines.length && lines[i+1].trim()) problems.push(`${file}:${i+1} heading needs following blank line`);
    }
    for(const m of line.matchAll(/\]\(([^\s)]+)(?:\s+"[^"]*")?\)/g)) links.push({url:m[1],line:i+1});
  }
  if(fence) problems.push(`${file} unclosed code fence`);
  return {anchors,links};
}
const parsed=new Map();
for(const file of files) {
  if(!fs.existsSync(path.join(root,file))) {problems.push(`missing handbook ${file}`);continue;}
  parsed.set(file,inspect(file));
}
let localLinks=0, anchorLinks=0;
for(const [file,data] of parsed) for(const {url,line} of data.links) {
  if(/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url)) continue;
  localLinks++;
  let pathname, fragment;
  try {const split=url.split('#');pathname=decodeURIComponent(split[0]);fragment=split.length>1?decodeURIComponent(split.slice(1).join('#')):undefined;}
  catch {problems.push(`${file}:${line} invalid encoded link ${url}`);continue;}
  const target=pathname?path.posix.normalize(path.posix.join(path.posix.dirname(file),pathname)):file;
  if(target.startsWith('../') || path.isAbsolute(pathname)) {problems.push(`${file}:${line} link escapes repository ${url}`);continue;}
  // Never inspect private environments, credentials, user inputs or historical receipts.
  if(/^(?:\.local|temp|\.git|\.codex|\.agents|\.aws)(?:\/|$)/.test(target)) {problems.push(`${file}:${line} private material linked as course content ${url}`);continue;}
  if(!fs.existsSync(path.join(root,target))) {problems.push(`${file}:${line} missing target ${url}`);continue;}
  if(fragment && parsed.has(target)) {
    anchorLinks++;
    if(!parsed.get(target).anchors.has(fragment)) problems.push(`${file}:${line} missing anchor ${url}`);
  }
}
// Immutable upstream Markdown and learner-owned submission files are explicit exceptions.
function walk(directory) {
  if(!fs.existsSync(path.join(root,directory))) return;
  for(const ent of fs.readdirSync(path.join(root,directory),{withFileTypes:true})) {
    if(ent.isSymbolicLink() || ['node_modules','dist','__pycache__','.pytest_cache','.ruff_cache','upstream','upstream-examples','.local'].includes(ent.name)) continue;
    const file=path.posix.join(directory,ent.name);
    if(file.startsWith('labs/capstone/submission/')) continue;
    if(ent.isDirectory()) walk(file);
    else if(ent.isFile() && file.endsWith('.md')) problems.push(`scattered authored Markdown outside docs: ${file}`);
  }
}
for(const directory of ['labs','resources','environments','projects/researchdesk','evidence']) walk(directory);
for(const directory of ['docs/plans','docs/learning','docs/capstone']) if(fs.existsSync(path.join(root,directory))) problems.push(`obsolete public documentation directory: ${directory}`);
console.log(JSON.stringify({scope:'whole-course-public-documentation',handbooks:13,sourceNotes:5,checkedDocuments:parsed.size,localLinks,anchorLinks,errors:problems},null,2));
process.exitCode=problems.length?1:0;

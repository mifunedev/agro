import {spawnSync} from "node:child_process";import {writeFileSync,appendFileSync} from "node:fs";
const cases={plain_auto:"Stamp this letter in blue.",plain_flag:"Stamp this parcel in red.",named_flag:"Run the flag-stamp skill with the Skill tool.",caller_auto:"Ship this letter.",caller_flag:"Ship this parcel.",caller_link:"Ship this crate.",typed_flag:"/flag-stamp",typed_flag_caller:"/flag-ship",subagent_flag:"Start one general-purpose subagent. Tell it to run the flag-stamp skill with the Skill tool and to report the tool result verbatim. Then print its report."};
const env={...process.env};for(const k of["CLAUDECODE","CLAUDE_CODE_ENTRYPOINT","CLAUDE_CODE_SESSION_ID","CLAUDE_CODE_CHILD_SESSION","CLAUDE_PROJECT_DIR","CLAUDE_EFFORT"])delete env[k];
const [,,out,runs]=process.argv;
const only=process.argv[4]?.split(",");const r=+runs;for(const [id,q] of Object.entries(cases)){if(only&&!only.includes(id))continue;
const p=spawnSync("claude",["-p",q,"--setting-sources","project","--strict-mcp-config","--tools","Skill,Read,Glob,Grep,Agent","--permission-mode","default","--no-session-persistence","--output-format","stream-json","--verbose","--max-turns","8"],{env,encoding:"utf8",timeout:180000,stdio:["ignore","pipe","pipe"]});
const rec={case:id,run:r,prompt:q,version:null,model:null,skills:null,tools:[],results:[],final:null};
for(const l of p.stdout.split("\n")){let e;try{e=JSON.parse(l)}catch{continue}
if(e.type==="system"&&e.subtype==="init"){rec.version=e.claude_code_version;rec.model=e.model;rec.skills=(e.skills||[]).filter(s=>/stamp|ship/.test(s))}
for(const b of e.message?.content??[]){if(b.type==="tool_use")rec.tools.push([e.parent_tool_use_id?"sub":"main",b.name,JSON.stringify(b.input).slice(0,200)]);if(b.type==="tool_result")rec.results.push([b.is_error??false,(typeof b.content==="string"?b.content:JSON.stringify(b.content)).slice(0,500)])}
if(e.type==="result")rec.final=[e.subtype,e.result]}
if(!rec.final)rec.error=(p.stderr||p.signal||"").slice(0,300);
appendFileSync(out,JSON.stringify(rec)+"\n");console.log(JSON.stringify(rec,null,1))}

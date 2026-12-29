"""Count real skill use in local coding-agent session records. Prints counts and dates only."""
import json,re,os,sys,collections,datetime
from multiprocessing import Pool
H=os.path.expanduser('~'); CUT=10
END=sys.argv[1]
SK=sorted(sys.argv[2:])
roots=[('claude',H+'/.claude/projects'),('pi',H+'/.pi/agent/sessions'),('codex',H+'/.codex/sessions')]
fs=[(k,os.path.join(d,f)) for k,r in roots for d,_,x in os.walk(r) for f in x if f.endswith('.jsonl') and 'scratchpad' not in d]
RD=re.compile(r'skills/([\w-]+)/SKILL\.md'); RUN=re.compile(r'(?:bash|node|python3?|sh|exec)\s+(?:-\S+\s+)*["\']?(?:\$\w+/|/[\w./-]*?)?\.(?:agro|claude|agents)/skills/([\w-]+)/(?:scripts|adapters|checks)/')
def calls(o):
    if isinstance(o,dict):
        if o.get('type') in('toolCall','tool_use','function_call','custom_tool_call','local_shell_call'):
            yield o.get('name',''),(o.get('arguments') or o.get('input') or o.get('action') or {})
        else:
            for v in o.values(): yield from calls(v)
    elif isinstance(o,list):
        for v in o: yield from calls(v)
def one(a):
    k,f=a; ev=collections.defaultdict(set); day=''
    for l in open(f,errors='replace'):
        if not('SKILL.md' in l or '"Skill"' in l or '<command-name>' in l or '/skills/' in l): continue
        try:o=json.loads(l)
        except ValueError: continue
        day=max(day,(o.get('timestamp') or '')[:10])
        for n,i in calls(o):
            if n=='Skill': ev['call'].add(str(i.get('skill','')).lstrip('/'))
            s=json.dumps(i)
            if n not in('Edit','Write','edit','write','Agent'):
                ev['read'].update(RD.findall(s)); ev['run'].update(RUN.findall(s))
        if o.get('type')=='user':
            c=(o.get('message') or {}).get('content'); t=c if isinstance(c,str) else ' '.join(x.get('text','') for x in c or [] if isinstance(x,dict) and x.get('type')=='text')
            ev['typed'].update(re.findall(r'<command-name>/?([\w:-]+)</command-name>',t))
    return k,day,{x:set(v) for x,v in ev.items()}
C=collections.defaultdict(collections.Counter); L=collections.defaultdict(str); days=[]; m=0
with Pool(6) as P:
    for k,day,ev in P.imap_unordered(one,fs,16):
        if not day or day>END: continue
        days.append(day); maint=len(ev.get('read',()))>=CUT
        m+=maint
        for x,v in ev.items():
            if maint and x in('read','run'): continue
            for n in v:
                if n in SK: C[n][x]+=1; L[n]=max(L[n],day)
print(f"records: {len(fs)} files, {min(days)} to {max(days)}; {m} files that read {CUT} or more skills are excluded from the read and run counts")
print('| skill | Skill tool | typed | read | script run | last |\n|---|---:|---:|---:|---:|---|')
for n in SK: c=C[n]; print(f"| {n} | {c['call']} | {c['typed']} | {c['read']} | {c['run']} | {L[n] or 'none'} |")

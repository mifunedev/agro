import re,sys
text=open(sys.argv[1]).read()
print("| Subject | G1 | G2 | G3 | Mean | SD | Mean per criterion C1 to Cn |\n|---|---:|---:|---:|---:|---:|---|")
for block in re.split(r"^## ",text,flags=re.M)[1:]:
    name=block.split("\n",1)[0]; totals=re.search(r"^totals:? (.+)$",block,re.M)[1].split()
    means=re.findall(r"^mean C\d+ (\S+)",block,re.M)
    print(f"| {name} | {' | '.join(totals)} | {re.search(r'mean: (\S+)',block)[1]} | {re.search(r'sd: (\S+)',block)[1]} | {' · '.join(means)} |")

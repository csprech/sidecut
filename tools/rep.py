# exact, single-occurrence replacements: python tools/rep.py file < pairs separated by lines of ==== and ----
import sys
p=sys.argv[1]; s=open(p,encoding='utf8',newline='').read(); cr='\r\n' in s; s=s.replace('\r\n','\n')
for blk in sys.stdin.buffer.read().decode('utf8').replace('\r\n','\n').strip('\n').split('\n====\n'):
    a,b=blk.split('\n----\n') if '\n----\n' in blk else (blk.replace('\n----',''),'')
    n=s.count(a)
    if n!=1: print('!!',n,a[:120]); sys.exit(1)
    s=s.replace(a,b)
open(p,'w',encoding='utf8',newline='').write(s.replace('\n','\r\n') if cr else s); print('ok',p)

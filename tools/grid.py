import sys
from PIL import Image
p,n,o=sys.argv[1],int(sys.argv[2]),sys.argv[3]; w=int(sys.argv[4]) if len(sys.argv)>4 else 840
ims=[Image.open(f'{p}_{i}.png').convert('RGB') for i in range(n)]; h=round(w*ims[0].height/ims[0].width)
W=Image.new('RGB',(w*2,h*((n+1)//2)))
for i,m in enumerate(ims): W.paste(m.resize((w,h)),((i%2)*w,(i//2)*h))
W.save(o)

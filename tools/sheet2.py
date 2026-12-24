# python tools/sheet2.py out.png cols width a.png b.png ...
import sys
from PIL import Image
o,c,w=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]);I=[Image.open(p).convert('RGB') for p in sys.argv[4:]];h=int(w*I[0].height/I[0].width);r=-(-len(I)//c);S=Image.new('RGB',(c*w,r*h))
for i,m in enumerate(I):S.paste(m.resize((w,h),3),((i%c)*w,(i//c)*h))
S.save(o)

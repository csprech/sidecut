# Stores a data file as a lossless picture, so that any web host that serves pictures can serve it: python tools/human/topng.py in.bin out.png
import sys, numpy as np
from PIL import Image
b = np.fromfile(sys.argv[1], 'u1'); w = 2048; h = -(-len(b) // w); a = np.zeros(w * h, 'u1'); a[:len(b)] = b
Image.fromarray(a.reshape(h, w), 'L').save(sys.argv[2], optimize=True); print(w, h, len(b))

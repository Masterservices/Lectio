"""Prints the values a reader cannot see. Usage: LAB_CORE=<libcore.so> forms_check.py <image> <pdf>..."""
import sys

import numpy as np
from PIL import Image

from core import Document

images = []
for path in sys.argv[2:]:
    pdf = Document(path)
    print('==', path.split('/')[-1])
    for name, text in pdf.alarms(0).items():
        print(f'{name:24} {text}')
    images += [pdf.render(0, 700, 990, mode) for mode in ('complete', 'print')]
    pdf.close()
Image.fromarray(np.hstack(images)).save(sys.argv[1])

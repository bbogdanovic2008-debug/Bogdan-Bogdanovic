"""Fetch the 360 photo of the Karadjordje stadium for version 3 into v3/photo.

The photo is (c) New Digital Vision and this repository is public, so the pictures are not stored here.
Their old tour is a Flash file; this takes the six cube sides out of it.
"""
import pathlib
import struct
import urllib.request
import zlib

URL = 'https://www.newdigitalvision.com/novisad/fcvojvodina01.swf'
SIDES = {138: 'front', 139: 'left', 140: 'up', 141: 'down', 142: 'right', 143: 'back'}  # front = west stand

out = pathlib.Path(__file__).parent / 'photo'
out.mkdir(exist_ok=True)
raw = urllib.request.urlopen(URL, timeout=60).read()
body = zlib.decompress(raw[8:])
pos = (5 + 4 * (body[0] >> 3) + 7) // 8 + 4
while pos < len(body):
    head = struct.unpack_from('<H', body, pos)[0]
    pos += 2
    tag, size = head >> 6, head & 63
    if size == 63:
        size = struct.unpack_from('<I', body, pos)[0]
        pos += 4
    data = body[pos:pos + size]
    pos += size
    if tag == 0:
        break
    if tag == 21:  # DefineBitsJPEG2: id, then a plain JPEG
        side = SIDES.get(struct.unpack_from('<H', data)[0])
        if side:
            (out / f'{side}.jpg').write_bytes(data[2:])
            print(side)

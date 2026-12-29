"""Generează iconițele PNG ale aplicației (Kai pe fundal închis) fără dependențe externe."""
import struct, zlib, math, os, sys

def png(path, w, h, px):
    raw = b''.join(b'\x00' + bytes(px[y * w * 4:(y + 1) * w * 4]) for y in range(h))
    def chunk(t, d):
        c = struct.pack('>I', len(d)) + t + d
        return c + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    data = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')
    open(path, 'wb').write(data)

def hexc(s):
    s = s.lstrip('#'); return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16))

def render(size, maskable=False):
    S = size / 512.0
    px = bytearray(size * size * 4)
    def inside_rrect(x, y, x0, y0, w, h, r):
        cx = min(max(x, x0 + r), x0 + w - r); cy = min(max(y, y0 + r), y0 + h - r)
        return (x - cx) ** 2 + (y - cy) ** 2 <= r * r and x0 <= x <= x0 + w and y0 <= y <= y0 + h
    shapes = []
    bg = hexc('#0C0D11')
    pad = 40 if maskable else 0
    sc = (512 - 2 * pad) / 512.0
    def T(v): return pad + v * sc
    shapes.append(('rrect', (0, 0, 512, 512, 0 if maskable else 112), bg))
    shapes.append(('rrect', (T(226), T(56), 60 * sc, 50 * sc, 12 * sc), hexc('#D99A00')))
    shapes.append(('rrect', (T(96), T(96), 320 * sc, 340 * sc, 150 * sc), hexc('#FFC83D')))
    shapes.append(('ell', (T(204), T(224), 34 * sc, 42 * sc), (255, 255, 255)))
    shapes.append(('ell', (T(308), T(224), 34 * sc, 42 * sc), (255, 255, 255)))
    shapes.append(('ell', (T(212), T(230), 19 * sc, 19 * sc), hexc('#1B1405')))
    shapes.append(('ell', (T(316), T(230), 19 * sc, 19 * sc), hexc('#1B1405')))
    shapes.append(('ell', (T(256), T(360), 56 * sc, 56 * sc), hexc('#D99A00')))
    shapes.append(('ell', (T(256), T(360), 48 * sc, 48 * sc), hexc('#FFF6DC')))
    shapes.append(('ell', (T(256), T(360), 7 * sc, 7 * sc), hexc('#1B1405')))
    shapes.append(('rrect', (T(251), T(322), 10 * sc, 40 * sc, 5 * sc), hexc('#1B1405')))
    shapes.append(('rrect', (T(232), T(296), 48 * sc, 9 * sc, 4.5 * sc), hexc('#1B1405')))
    SS = 3
    for y in range(size):
        for x in range(size):
            acc = [0, 0, 0, 0]
            for sy in range(SS):
                for sx in range(SS):
                    X = (x + (sx + .5) / SS) / S; Y = (y + (sy + .5) / SS) / S
                    col = None
                    for kind, g, c in shapes:
                        if kind == 'rrect' and inside_rrect(X, Y, *g): col = c
                        elif kind == 'ell' and ((X - g[0]) / g[2]) ** 2 + ((Y - g[1]) / g[3]) ** 2 <= 1: col = c
                    if col: acc[0] += col[0]; acc[1] += col[1]; acc[2] += col[2]; acc[3] += 255
            n = SS * SS
            i = (y * size + x) * 4
            a = acc[3] / n
            if a:
                px[i] = int(acc[0] / (acc[3] / 255)); px[i + 1] = int(acc[1] / (acc[3] / 255)); px[i + 2] = int(acc[2] / (acc[3] / 255))
            px[i + 3] = int(a)
    return px

out = sys.argv[1]
for name, size, mask in [('icon-192.png', 192, False), ('icon-512.png', 512, True), ('apple-touch-icon.png', 180, True)]:
    png(os.path.join(out, name), size, size, render(size, mask))
    print('wrote', name)

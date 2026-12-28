"""Enlarge a photo 4x with Real-ESRGAN weights on onnxruntime. up.py big|small:threads in out [x0 y0 x1 y1]"""
import sys, time, zipfile, pickle, collections
import numpy as np, onnx, onnxruntime as ort
from onnx import helper as h, numpy_helper as nh, TensorProto as TP
from PIL import Image

M = 'models/'  # weights from github.com/xinntao/Real-ESRGAN releases
kind, th = sys.argv[1].split(':')


def load(path):
    """Read a torch checkpoint: only plain tensors are allowed, nothing else can be built."""
    z = zipfile.ZipFile(path); root = next(n for n in z.namelist() if n.endswith('data.pkl'))[:-8]

    def tensor(st, off, size, stride, *_):
        n = int(np.prod(size)); return st[off:off + n].reshape(size)

    class U(pickle.Unpickler):
        def find_class(s, m, n):
            if (m, n) == ('torch._utils', '_rebuild_tensor_v2'): return tensor
            if (m, n) == ('collections', 'OrderedDict'): return collections.OrderedDict
            if m == 'torch' and n in ('FloatStorage', 'HalfStorage'): return np.float32 if n[0] == 'F' else np.float16
            raise pickle.UnpicklingError(f'{m}.{n}')

        def persistent_load(s, p): return np.frombuffer(z.read(f'{root}data/{p[2]}'), p[1])

    d = U(z.open(root + 'data.pkl')).load(); return d.get('params_ema') or d['params']


sd = load(M + ('RealESRGAN_x4plus.pth' if kind == 'big' else 'realesr-general-x4v3.pth'))
nodes, init, k = [], [], 0


def op(t, *i, **a):
    global k; k += 1; nodes.append(h.make_node(t, list(i), [f't{k}'], **a)); return f't{k}'


def const(v): global k; k += 1; init.append(nh.from_array(np.asarray(v, np.float32), f'c{k}')); return f'c{k}'
def conv(x, n):
    for p in ('weight', 'bias'): init.append(nh.from_array(np.ascontiguousarray(sd[f'{n}.{p}'], np.float32), f'{n}.{p}'))
    return op('Conv', x, n + '.weight', n + '.bias', kernel_shape=[3, 3], pads=[1] * 4)


S = const(.2); lr = lambda x: op('LeakyRelu', x, alpha=.2)
up = lambda x, s: op('Resize', x, '', const([1, 1, s, s]), mode='nearest', coordinate_transformation_mode='asymmetric', nearest_mode='floor')
if kind == 'big':
    first = a = conv('x', 'conv_first')
    for b in range(23):
        r = a
        for d in (1, 2, 3):
            f = [r]
            for i in range(1, 5): f.append(lr(conv(op('Concat', *f, axis=1) if i > 1 else r, f'body.{b}.rdb{d}.conv{i}')))
            r = op('Add', op('Mul', conv(op('Concat', *f, axis=1), f'body.{b}.rdb{d}.conv5'), S), r)
        a = op('Add', op('Mul', r, S), a)
    a = op('Add', first, conv(a, 'conv_body'))
    for n in ('conv_up1', 'conv_up2'): a = lr(conv(up(a, 2), n))
    y = conv(lr(conv(a, 'conv_hr')), 'conv_last')
else:
    y = 'x'
    for i in range(33):
        y = conv(y, f'body.{2*i}'); n = f'body.{2*i+1}.weight'; init.append(nh.from_array(np.asarray(sd[n], np.float32).reshape(-1, 1, 1), n)); y = op('PRelu', y, n)
    y = op('Add', op('DepthToSpace', conv(y, 'body.66'), blocksize=4, mode='CRD'), up('x', 4))
nodes.append(h.make_node('Clip', [y, const(0), const(1)], ['y']))
g = h.make_graph(nodes, 'g', [h.make_tensor_value_info('x', TP.FLOAT, [1, 3, 'H', 'W'])], [h.make_tensor_value_info('y', TP.FLOAT, None)], init)
o = ort.SessionOptions(); o.intra_op_num_threads = int(th)
net = ort.InferenceSession(h.make_model(g, opset_imports=[h.make_opsetid('', 17)], ir_version=8).SerializeToString(), o)
im = Image.open(sys.argv[2]).convert('RGB')
if len(sys.argv) > 4: im = im.crop(tuple(map(int, sys.argv[4:8])))
a = np.asarray(im, np.float32).transpose(2, 0, 1)[None] / 255
H, W = a.shape[2:]; T, P = 200, 12; out = np.zeros((H * 4, W * 4, 3), np.uint8); t0 = time.time()
xs = [(x, y) for y in range(0, H, T) for x in range(0, W, T)]
for i, (x, y) in enumerate(xs):
    x0, y0, x1, y1 = max(0, x - P), max(0, y - P), min(W, x + T + P), min(H, y + T + P)
    r = net.run(None, {'x': a[:, :, y0:y1, x0:x1]})[0][0].transpose(1, 2, 0); xe, ye = min(W, x + T), min(H, y + T)
    out[y * 4:ye * 4, x * 4:xe * 4] = (r[(y - y0) * 4:(ye - y0) * 4, (x - x0) * 4:(xe - x0) * 4] * 255 + .5).astype(np.uint8)
    print(f'{i+1}/{len(xs)} {time.time()-t0:.0f}s', flush=True)
Image.fromarray(out).save(sys.argv[3])

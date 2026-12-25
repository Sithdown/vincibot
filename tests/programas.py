"""Ejecuta cada programa contra un robot falso: triangulo, unos segundos y circulo."""
import itertools, json, subprocess, sys, types, random
JS = """import('./docs/programas.js').then(({PROGRAMS,TEMPLATE,MOTOR_MODULE,drawing})=>{const o=[['modulo',MOTOR_MODULE],['plantilla',TEMPLATE],['dibujo',drawing([[0,100],[-90,50],[45,3]],40)],['dibujo largo',drawing(Array.from({length:900},(_,i)=>[i%397-198,i+1]),40)],['dibujo de un tramo',drawing([[0,100]],40)]];
for(const p of PROGRAMS)for(const f of['min','def','max'])o.push([p.id+' '+f,p.code(Object.fromEntries(p.params.map(q=>[q.key,q[f]])))]);console.log(JSON.stringify(o))})"""
progs = json.loads(subprocess.run(['node', '-e', JS], capture_output=True, check=True).stdout)
EFFECTS = {'police car', 'ambulance', 'fire engine', 'train', 'train whistle', 'boat whistle', 'aircraft', 'automobile'}
EMOTIONS = {'happy', 'angry', 'sad', 'surprised', 'feared', 'disgusted', 'joyful', 'dizzy', 'fatigued', 'sleepy', 'awake', 'proud'}
SONGS = {'parade of the wooden soldiers', 'jingle bells', 'twinkle', 'ode to joy', 'happy birthday to you'}
def simulate(name, src, limit, seed=1):
    assert src.isascii(), name
    clock, calls, rnd = [0], [], random.Random(seed)
    ends = {}
    def rec(n, ret=None, ms=5):
        def f(*a):
            clock[0] += ms; calls.append((n,) + a)
            return ret() if callable(ret) else ret
        return f
    def wheel(w, s): assert w in 'LR' and -100 <= s <= 100; ends['wheel' + w] = s; clock[0] += 5; calls.append(('wheel', w, s))
    def start(d, s): assert d in ('forward', 'backward', 'left', 'right') and 0 <= s <= 100; ends['move'] = s; clock[0] += 5; calls.append(('start', d, s))
    def stop(): ends.update(move=0, wheelL=0, wheelR=0)
    def turn(d, n, u): assert isinstance(n, int) and u == 'degrees'; calls.append(('turn', n)); clock[0] += 500
    def raw(n, v, w): assert type(n) is int and n and 0 < v <= 100 and w is True; calls.append(('raw', n)); clock[0] += 400
    def sing(n, w):
        assert n in SONGS; calls.append(('sing', n))
        if w: clock[0] += 5000
        else: ends['song'] = 1
    square = [False, 0]
    def pressed(b):
        assert b in ('circular', 'square', 'triangle')
        if b == 'circular': return clock[0] > limit
        if clock[0] >= square[1]: square[:] = [not square[0], clock[0] + rnd.randint(60, 1500)]
        return square[0]
    def write(t): assert type(t) is str and t.isascii(); clock[0] += 2000; calls.append(('write', t))
    def pixel(x, y, b): assert all(type(v) is int for v in (x, y, b)) and 0 <= x < 16 and 0 <= y < 8 and 0 <= b <= 100, (x, y, b); clock[0] += 2; calls.append(('pixel', x, y, b))
    def tone(n, b): assert type(n) is int and 36 <= n <= 96 and 0 < b <= 2; clock[0] += int(b * 600); calls.append(('tone', n))
    def effect(n, w): assert n in EFFECTS; clock[0] += 3000; calls.append(('effect', n))
    def emotion(n): assert n in EMOTIONS; clock[0] += 2000; calls.append(('emotion', n))
    def behavior(n): assert n in ('look around', 'circling', 'shake', 'sprint', 'hurt'); clock[0] += 3000; calls.append(('behavior', n))
    def lego(s): assert -100 <= s <= 100; ends['lego'] = s; calls.append(('lego', s)); clock[0] += 5
    held = [0, 0]
    def ir():
        # Tecla mantenida un rato, con algun hueco; a veces nombre y a veces numero
        if clock[0] >= held[1]: held[:] = [rnd.choice([0, 0, 'forward', 'left', 4, 8, 'dance', 'led', 'music', '1', 13, 'mode', 'play']), clock[0] + rnd.randint(200, 1500)]
        return 0 if rnd.random() < .3 else held[0]
    ns = types.SimpleNamespace
    handlers = []
    class Ev:
        def __getattr__(self, k): assert k == 'button_triangle_pressed', k; return lambda f: handlers.append(f) or f
    t = types.ModuleType('time')
    t.sleep = lambda s: clock.__setitem__(0, clock[0] + int(s * 1000))
    t.ticks_ms = lambda: clock[0]; t.ticks_add = lambda a, b: a + b; t.ticks_diff = lambda a, b: a - b
    ext, lm = types.ModuleType('extention'), types.ModuleType('extention.lego_motor'); lm.run = lego; ext.lego_motor = lm
    old = sys.modules['time']; sys.modules.update({'time': t, 'extention': ext, 'extention.lego_motor': lm})
    env = dict(event=Ev(),
        button=ns(is_pressed=pressed),
        motion=ns(start_moving=start, stop_moving=stop, move_position=rec('move', ms=500), move_angle=turn, motor_pwm=wheel,
            move_raw_angle=raw, move_raw_position=raw),
        leds=ns(show_all=lambda r, g, b: [0 <= x <= 255 or 1 / 0 for x in (r, g, b)] and calls.append(('leds', r, g, b))),
        led_matrix=ns(write=write, clear=rec('clear'), set_pixel=pixel),
        audio=ns(effect=effect, play_tone=tone, sing=sing, play_stop=lambda: ends.update(song=0)),
        action=ns(dance=rec('dance', ms=8000), emotion=emotion, behavior=behavior),
        sensor=ns(get_obstacle_avoidance_value=lambda: rnd.choice((0, rnd.uniform(3, 60))), is_line_following_sensor_detected=lambda n, v: rnd.random() < .5,
            get_ir_code=ir,
            is_color_detected=lambda c: rnd.random() < .2, get_brightness=lambda s: rnd.randint(0, 100), loudness=lambda: rnd.randint(0, 100)))
    try:
        exec(compile(src, name, 'exec'), env)
        assert len(handlers) == 1 and not calls, f'{name}: no debe moverse al encender'
        handlers[0]()
        assert not any(ends.values()), f'{name}: queda algo en marcha {ends}'
        assert env['activo'] is False and (limit < 1000 or len(calls) > 2), f'{name}: no hace nada'
    finally: sys.modules['time'] = old
    return calls, clock[0]
def check_module(src):
    assert src.isascii()
    duty, freq = {}, {}
    class Pin:
        OUT = 1
        def __init__(self, n, mode): self.n = n
    class PWM:
        def __init__(self, pin): self.n = pin.n
        def deinit(self): duty[self.n] = 0
        def freq(self, f): freq[self.n] = f
        def duty(self, d): assert isinstance(d, int) and 0 <= d <= 1023; duty[self.n] = d
    m = types.ModuleType('machine'); m.Pin, m.PWM = Pin, PWM; sys.modules['machine'] = m
    env = {}; exec(compile(src, 'modulo', 'exec'), env)
    assert not duty, 'el modulo no debe mover nada al cargarse'
    for v, want in ((100, (1023, 0)), (-100, (0, 1023)), (50, (511, 0)), (500, (1023, 0)), (0, (0, 0))):
        env['run'](v); assert (duty[7], duty[11]) == want and freq == {7: 20000, 11: 20000}, v
check_module(progs.pop(0)[1])
for name, src in progs:
    random.seed(7)
    for limit, seed in ((300, 1), (900, 2), (2500, 3), (6000, 4), (20000, 5), (20000, 6)):
        calls, end = simulate(name, src, limit, seed)
        assert end < limit + 20000, f'{name}: tarda demasiado en parar ({end})'
    if name.startswith('figuras'):
        c, _ = simulate(name, src, 10**9); assert sum(x[1] for x in c if x[0] == 'turn') == 360
print(len(progs), 'variantes correctas')

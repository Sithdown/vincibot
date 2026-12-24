"""Ejecuta cada programa contra un robot falso: triangulo, unos segundos y circulo."""
import itertools, json, subprocess, sys, types, random
JS = """import('./docs/programas.js').then(({PROGRAMS,TEMPLATE,MOTOR_MODULE,drawing})=>{const o=[['modulo',MOTOR_MODULE],['plantilla',TEMPLATE],['dibujo',drawing([[0,100],[-90,50],[45,3]],40)],['dibujo de un tramo',drawing([[0,100]],40)]];
for(const p of PROGRAMS)for(const f of['min','def','max'])o.push([p.id+' '+f,p.code(Object.fromEntries(p.params.map(q=>[q.key,q[f]])))]);console.log(JSON.stringify(o))})"""
progs = json.loads(subprocess.run(['node', '-e', JS], capture_output=True, check=True).stdout)
SONGS = {'jingle bells', 'twinkle', 'ode to joy', 'happy birthday to you'}
def simulate(name, src, limit):
    assert src.isascii(), name
    clock, calls, rnd = [0], [], random.Random(1)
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
    def sing(n, w): assert n in SONGS; clock[0] += 5000; calls.append(('sing', n))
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
        button=ns(is_pressed=lambda b: b == 'circular' and clock[0] > limit),
        motion=ns(start_moving=start, stop_moving=stop, move_position=rec('move', ms=500), move_angle=turn, motor_pwm=wheel,
            move_raw_angle=raw, move_raw_position=raw),
        leds=ns(show_all=lambda r, g, b: [0 <= x <= 255 or 1 / 0 for x in (r, g, b)] and calls.append(('leds', r, g, b))),
        led_matrix=ns(write=rec('write', ms=2000), clear=rec('clear')),
        audio=ns(effect=rec('effect', ms=3000), play_tone=rec('tone', ms=300), sing=sing),
        action=ns(dance=rec('dance', ms=8000), emotion=rec('emotion', ms=2000)),
        sensor=ns(get_obstacle_avoidance_value=lambda: rnd.uniform(3, 60), is_line_following_sensor_detected=lambda n, v: rnd.random() < .5,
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
    for limit in (300, 20000):
        calls, end = simulate(name, src, limit)
        assert end < limit + 20000, f'{name}: tarda demasiado en parar ({end})'
    if name.startswith('figuras'):
        c, _ = simulate(name, src, 10**9); assert sum(x[1] for x in c if x[0] == 'turn') == 360
print(len(progs), 'variantes correctas')

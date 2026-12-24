"""Conduce el programa del mando con una secuencia de teclas y comprueba los movimientos."""
import subprocess, types, sys
JS = "import('./docs/programas.js').then(m=>process.stdout.write(m.PROGRAMS.find(p=>p.id=='mando').code({})))"
src = subprocess.run(['node', '-e', JS], capture_output=True, check=True, text=True).stdout
def drive(keys):
    clock, calls, on = [0], [], []
    t = types.ModuleType('time')
    t.sleep = lambda s: clock.__setitem__(0, clock[0] + int(s * 1000))
    t.ticks_ms = lambda: clock[0]; t.ticks_add = lambda a, b: a + b; t.ticks_diff = lambda a, b: a - b
    total = sum(ms for _, ms in keys)
    def ir():
        at = 0
        for k, ms in keys:
            at += ms
            if clock[0] < at: return 0 if k and clock[0] // 30 % 4 else k  # el mando solo repite cada 120 ms
        return 0
    ns = types.SimpleNamespace
    ev = type('E', (), {'__getattr__': lambda s, k: lambda f: on.append(f)})()
    env = dict(event=ev, button=ns(is_pressed=lambda b: clock[0] > total + 1000), sensor=ns(get_ir_code=ir),
        motion=ns(start_moving=lambda d, v: calls.append((d, v)), stop_moving=lambda: calls.append('stop')),
        leds=ns(show_all=lambda *a: None), led_matrix=ns(clear=lambda: None),
        audio=ns(play_tone=lambda *a: calls.append('tono'), play_stop=lambda: None), action=ns(dance=lambda n: calls.append('baile')))
    old = sys.modules['time']; sys.modules['time'] = t
    try: exec(compile(src, 'mando', 'exec'), env); on[0]()
    finally: sys.modules['time'] = old
    assert calls.pop() == 'stop'  # parada final
    return calls
assert drive([('forward', 1500), (0, 800)]) == [('forward', 60), 'stop']
assert drive([(4, 900), (7, 900), (0, 800)]) == [('forward', 60), ('right', 60), 'stop']
assert drive([('3', 500), (0, 500), ('backward', 600), (0, 500)]) == [('backward', 100), 'stop']
assert drive([('forward', 900), ('play', 500), (0, 500)]) == [('forward', 60), 'stop']
assert drive([('music', 900), (0, 500), ('music', 300), (0, 500)]) == ['tono', 'tono']
print('mando correcto')

"""Un jugador que repite el ritmo mas despacio debe acertar; uno que lo hace todo igual, fallar."""
import random, subprocess, sys, types
JS = "import('./docs/programas.js').then(m=>process.stdout.write(m.PROGRAMS.find(p=>p.id=='ritmo').code({n:3})))"
src = subprocess.run(['node', '-e', JS], capture_output=True, check=True, text=True).stdout
def play(copy, rounds=6):
    clock, beats, press, result, on = [0], [], [], [], []
    t = types.ModuleType('time')
    t.sleep = lambda s: clock.__setitem__(0, clock[0] + max(1, int(s * 1000)))
    t.ticks_ms = lambda: clock[0]; t.ticks_add = lambda a, b: a + b; t.ticks_diff = lambda a, b: a - b
    def tone(n, b):
        clock[0] += int(b * 1000)
        if n == 67: beats.append(clock[0])
        elif n in (76, 43): result.append((n == 76, len(beats))); beats.clear(); press.clear()
    def pressed(b):
        if b == 'circular': return len(result) >= rounds
        if b == 'square' and beats and clock[0] - beats[-1] > 1100 and not press:
            at = clock[0] + 300
            for i, x in enumerate(beats): press.append(at + (copy * (x - beats[0]) if copy else i * 500))
        return any(p <= clock[0] < p + 90 for p in press)
    ns, no = types.SimpleNamespace, lambda *a: None
    ev = type('E', (), {'__getattr__': lambda s, k: lambda f: on.append(f)})()
    old = sys.modules['time']; sys.modules['time'] = t
    try:
        exec(compile(src, 'ritmo', 'exec'), dict(event=ev, button=ns(is_pressed=pressed), audio=ns(play_tone=tone, play_stop=no),
            leds=ns(show_all=no), led_matrix=ns(clear=no), motion=ns(stop_moving=no))); on[0]()
    finally: sys.modules['time'] = old
    return result
random.seed(3)
good, bad = play(1.3), play(0)
assert [g for g, _ in good] == [True] * 6 and [n for _, n in good] == [3, 4, 5, 6, 7, 8], good
assert not any(g for g, _ in bad), bad
print('ritmo correcto')

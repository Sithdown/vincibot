// Programas de MicroPython que se graban en el robot.
// Triángulo: empezar. Círculo (mantener): parar.
export const MARK = '# vincibot-web';

const wrap = (name, body, { motor = false, imports = '' } = {}) => `${MARK}: ${name}
# Triangulo: empezar. Circulo (mantener): parar.
import time
${imports}${motor ? '\nimport extention.lego_motor as lego_motor' : ''}
activo = False

def seguir():
    return not button.is_pressed('circular')

def espera(segundos):
    fin = time.ticks_add(time.ticks_ms(), int(segundos * 1000))
    while time.ticks_diff(fin, time.ticks_ms()) > 0:
        if not seguir():
            return False
        time.sleep(0.05)
    return seguir()

${body.trim()}

@event.button_triangle_pressed
def al_pulsar_triangulo():
    global activo
    if activo:
        return
    activo = True
    try:
        programa()
    finally:
        motion.stop_moving()${motor ? '\n        lego_motor.run(0)' : ''}
        audio.play_stop()
        leds.show_all(0, 0, 0)
        led_matrix.clear()
        activo = False
`;
const speed = (def = 40) => ({ key: 'v', label: 'Velocidad', min: 20, max: 100, step: 5, def, unit: '%' });

const POWER = def => ({ key: 'v', label: 'Potencia del motor', min: 30, max: 100, step: 5, def, unit: '%' });
const TIME = (label, def) => ({ key: 't', label, min: 0.1, max: 3, step: 0.1, def, unit: 's' });
const DISTANCIA = `def distancia():
    # Un 0 se toma como que no hay nada delante
    d = sensor.get_obstacle_avoidance_value()
    return d if d else 999
`;

export const GROUPS = { mover: 'Moverse', juegos: 'Juegos', musica: 'Luz y música', lego: 'Montajes LEGO' };
export const PROGRAMS = [
  { id: 'obstaculos', group: 'mover', name: 'Esquivar obstáculos', text: 'Avanza y gira cuando encuentra algo delante.',
    params: [speed(), { key: 'd', label: 'Distancia', min: 8, max: 40, step: 1, def: 15, unit: 'cm' }],
    code: p => wrap('Esquivar obstaculos', `
def programa():
    lado = 'left'
    while seguir():
        leds.show_all(0, 80, 0)
        motion.start_moving('forward', ${p.v})
        while seguir() and sensor.get_obstacle_avoidance_value() > ${p.d}:
            time.sleep(0.05)
        motion.stop_moving()
        if not seguir():
            return
        leds.show_all(120, 0, 0)
        motion.move_position('backward', 5, 'cm')
        motion.move_angle(lado, 100, 'degrees')
        lado = 'right' if lado == 'left' else 'left'
`) },
  { id: 'linea', group: 'mover', name: 'Seguir una línea', text: 'Sigue una línea negra sobre fondo claro. Colócalo encima antes de empezar.',
    params: [speed(50)],
    code: p => wrap('Seguir una linea', `
def ruedas(izquierda, derecha):
    # La rueda izquierda avanza con valores negativos
    motion.motor_pwm('L', -izquierda)
    motion.motor_pwm('R', derecha)

def programa():
    rapido = ${p.v}
    lento = rapido * 2 // 5
    while seguir():
        a = sensor.is_line_following_sensor_detected(2, 1)
        b = sensor.is_line_following_sensor_detected(4, 1)
        if a and b:
            ruedas(rapido, rapido)
        elif b:
            ruedas(lento, rapido)
        elif a:
            ruedas(rapido, lento)
        time.sleep(0.01)
    ruedas(0, 0)
`) },
  { id: 'figuras', group: 'mover', name: 'Dibujar figuras', text: 'Recorre un polígono: con 3 lados un triángulo, con 4 un cuadrado.',
    params: [{ key: 'n', label: 'Lados', min: 3, max: 10, step: 1, def: 4, unit: '' }, { key: 'l', label: 'Longitud del lado', min: 3, max: 40, step: 1, def: 10, unit: 'cm' }],
    code: p => wrap('Dibujar figuras', `
def programa():
    lados = ${p.n}
    girado = 0
    for i in range(lados):
        if not seguir():
            return
        motion.move_position('forward', ${p.l}, 'cm')
        # Reparte el redondeo para sumar 360 grados justos
        objetivo = 360 * (i + 1) // lados
        motion.move_angle('right', objetivo - girado, 'degrees')
        girado = objetivo
`) },
  { id: 'baile', group: 'musica', name: 'Baile', text: 'Bailes, caras y luces, uno detrás de otro.',
    params: [{ key: 'n', label: 'Bailes', min: 1, max: 6, step: 1, def: 2, unit: '' }],
    code: p => wrap('Baile', `
def programa():
    bailes = ('samba', 'rock', 'tango', 'polka', 'jazz', 'waltz')
    for i in range(${p.n}):
        if not seguir():
            return
        action.dance(bailes[i])
    if seguir():
        action.emotion('proud')
`) },
  { id: 'semaforo', group: 'mover', name: 'Semáforo', text: 'Avanza en verde, va despacio en amarillo y se para en rojo.',
    params: [{ key: 't', label: 'Tiempo en verde', min: 1, max: 10, step: 1, def: 3, unit: 's' }, speed(40)],
    code: p => wrap('Semaforo', `
def programa():
    while seguir():
        leds.show_all(0, 150, 0)
        motion.start_moving('forward', ${p.v})
        if not espera(${p.t}):
            return
        leds.show_all(150, 100, 0)
        motion.start_moving('forward', 20)
        if not espera(1.5):
            return
        motion.stop_moving()
        leds.show_all(150, 0, 0)
        if not espera(3):
            return
`) },
  { id: 'alarma', group: 'juegos', name: 'Alarma', text: 'Vigila quieto y hace sonar la sirena si algo se acerca.',
    params: [{ key: 'd', label: 'Distancia', min: 5, max: 40, step: 1, def: 20, unit: 'cm' }],
    code: p => wrap('Alarma', `
def programa():
    led_matrix.write('3 2 1')
    while seguir():
        leds.show_all(0, 0, 40)
        if sensor.get_obstacle_avoidance_value() < ${p.d}:
            leds.show_all(255, 0, 0)
            audio.effect('police car', True)
        time.sleep(0.05)
`) },
  { id: 'colores', group: 'musica', name: 'Detector de colores', text: 'Enciende las luces del color que ve debajo y toca una nota distinta.',
    params: [],
    code: () => wrap('Detector de colores', `
colores = (
    ('red', (255, 0, 0), 60),
    ('yellow', (255, 180, 0), 62),
    ('green', (0, 255, 0), 64),
    ('blue', (0, 0, 255), 65),
    ('purple', (160, 0, 255), 67),
)

def programa():
    ultimo = None
    while seguir():
        visto = None
        for nombre, rgb, nota in colores:
            if sensor.is_color_detected(nombre):
                visto = nombre
                if visto != ultimo:
                    leds.show_all(rgb[0], rgb[1], rgb[2])
                    audio.play_tone(nota, 0.5)
                break
        if visto is None and ultimo is not None:
            leds.show_all(0, 0, 0)
        ultimo = visto
        time.sleep(0.1)
`) },
  { id: 'lampara', group: 'musica', name: 'Luz nocturna', text: 'Se enciende sola cuando la habitación se queda a oscuras.',
    params: [{ key: 'u', label: 'Umbral de luz', min: 1, max: 60, step: 1, def: 10, unit: '%' }],
    code: p => wrap('Luz nocturna', `
def programa():
    encendida = None
    while seguir():
        luz = (sensor.get_brightness('left') + sensor.get_brightness('right')) / 2
        # Margen para que su propia luz no la haga parpadear
        ahora = luz < (${p.u} + 15 if encendida else ${p.u})
        if ahora != encendida:
            if ahora:
                leds.show_all(255, 120, 30)
            else:
                leds.show_all(0, 0, 0)
            encendida = ahora
        if not espera(0.3):
            return
`) },
  { id: 'musica', group: 'musica', name: 'Caja de música', text: 'Toca canciones con luces de colores.',
    params: [{ key: 'n', label: 'Canciones', min: 1, max: 4, step: 1, def: 2, unit: '' }],
    code: p => wrap('Caja de musica', `
def programa():
    canciones = ('jingle bells', 'twinkle', 'ode to joy', 'happy birthday to you')
    luces = ((200, 0, 0), (0, 0, 200), (200, 120, 0), (120, 0, 200))
    for i in range(${p.n}):
        if not seguir():
            return
        r, g, b = luces[i]
        leds.show_all(r, g, b)
        audio.sing(canciones[i], True)
`) },
  { id: 'palmas', group: 'mover', name: 'Obedece a las palmas', text: 'Una palmada y avanza; otra y se para.',
    params: [speed(), { key: 'r', label: 'Ruido necesario', min: 20, max: 95, step: 5, def: 60, unit: '' }],
    code: p => wrap('Obedece a las palmas', `
def programa():
    andando = False
    while seguir():
        if sensor.loudness() > ${p.r}:
            andando = not andando
            if andando:
                leds.show_all(0, 150, 0)
                motion.start_moving('forward', ${p.v})
            else:
                leds.show_all(150, 0, 0)
                motion.stop_moving()
            if not espera(0.8):
                return
        time.sleep(0.02)
`) },
  { id: 'mando', group: 'mover', name: 'Mando infrarrojo', text: 'Conduce con el mando oficial: flechas para moverte, 1, 2 y 3 para la velocidad, y las teclas de luz, música y baile.',
    params: [],
    code: () => wrap('Mando infrarrojo', `
# Por si el firmware da el numero de la tecla en vez del nombre
numeros = {1: 'volume', 2: 'mode', 3: 'speed', 4: 'forward', 5: 'left', 6: 'play', 7: 'right',
    8: 'backward', 9: 'dance', 10: 'led', 11: 'music', 12: '1', 13: '2', 14: '3'}
velocidades = {'1': 30, '2': 60, '3': 100}
luces = ((0, 0, 0), (0, 0, 200), (0, 200, 0), (200, 0, 0), (200, 120, 0))

def programa():
    velocidad = 60
    luz = 1
    marcha = None
    anterior = None
    visto = time.ticks_ms()
    leds.show_all(0, 0, 200)
    while seguir():
        codigo = sensor.get_ir_code()
        tecla = numeros.get(codigo, codigo)
        ahora = time.ticks_ms()
        if not tecla:
            # El mando repite la senal: se espera un poco antes de darla por perdida
            if time.ticks_diff(ahora, visto) > 300:
                if marcha:
                    motion.stop_moving()
                marcha = None
                anterior = None
            time.sleep(0.03)
            continue
        visto = ahora
        if tecla in ('forward', 'backward', 'left', 'right'):
            if marcha != tecla:
                motion.start_moving(tecla, velocidad)
                marcha = tecla
        elif tecla != anterior:
            if marcha:
                motion.stop_moving()
                marcha = None
            if tecla in velocidades:
                velocidad = velocidades[tecla]
            elif tecla == 'led':
                luz = (luz + 1) % len(luces)
                r, g, b = luces[luz]
                leds.show_all(r, g, b)
            elif tecla == 'music':
                audio.play_tone(72, 0.3)
            elif tecla == 'dance':
                action.dance('samba')
                visto = time.ticks_ms()
        anterior = tecla
        time.sleep(0.03)
`) },
  { id: 'motor', group: 'lego', name: 'Motor del kit', text: 'Mueve el motor del Creator Kit a un lado y a otro. Antes, comprueba en Robot que se mueve.',
    params: [{ key: 'v', label: 'Potencia', min: 30, max: 100, step: 5, def: 100, unit: '%' }, { key: 't', label: 'Tiempo por sentido', min: 1, max: 10, step: 1, def: 2, unit: 's' }],
    code: p => wrap('Motor del kit', `
def programa():
    try:
        while seguir():
            lego_motor.run(${p.v})
            if not espera(${p.t}):
                return
            lego_motor.run(-${p.v})
            if not espera(${p.t}):
                return
    finally:
        lego_motor.run(0)
`, { motor: true }) },
  { id: 'perrito', group: 'mover', name: 'Perrito faldero', text: 'Sigue tu mano: se acerca si la alejas y retrocede si te arrimas.',
    params: [{ key: 'd', label: 'Distancia preferida', min: 8, max: 25, step: 1, def: 14, unit: 'cm' }, speed(40)],
    code: p => wrap('Perrito faldero', `
${DISTANCIA}
def programa():
    marcha = None
    while seguir():
        d = distancia()
        if d > 45 or abs(d - ${p.d}) <= 3:
            nueva = None
        elif d > ${p.d}:
            nueva = 'forward'
        else:
            nueva = 'backward'
        if nueva != marcha:
            if nueva:
                motion.start_moving(nueva, ${p.v})
                leds.show_all(0, 120, 60)
            else:
                motion.stop_moving()
                leds.show_all(0, 0, 80)
            marcha = nueva
        time.sleep(0.05)
`) },
  { id: 'polilla', group: 'mover', name: 'Polilla', text: 'Busca la luz. Apaga la lámpara y guíalo con una linterna.',
    params: [speed(40)],
    code: p => wrap('Polilla', `
${DISTANCIA}
def programa():
    base = ${p.v}
    leds.show_all(0, 0, 0)
    while seguir():
        if distancia() < 8:
            motion.stop_moving()
            action.emotion('joyful')
            return
        izquierda = sensor.get_brightness('left')
        derecha = sensor.get_brightness('right')
        # Frena la rueda del lado con mas luz para girar hacia alli
        curva = int(max(-base, min(base, (izquierda - derecha) * 2)))
        motion.motor_pwm('L', -(base - max(curva, 0)))
        motion.motor_pwm('R', base + min(curva, 0))
        time.sleep(0.05)
`) },
  { id: 'sumo', group: 'mover', name: 'Sumo', text: 'Empuja fuera del círculo todo lo que encuentre, sin salirse él. Haz un círculo negro grande, de unos 60 cm, sobre fondo claro.',
    params: [speed(60)],
    code: p => wrap('Sumo', `
${DISTANCIA}
def en_el_borde():
    for n in (1, 3, 5):
        if sensor.is_line_following_sensor_detected(n, 1):
            return True
    return False

def programa():
    while seguir():
        leds.show_all(0, 0, 120)
        motion.start_moving('left', 30)
        inicio = time.ticks_ms()
        while seguir() and distancia() > 35 and time.ticks_diff(time.ticks_ms(), inicio) < 5000:
            time.sleep(0.02)
        leds.show_all(200, 0, 0)
        motion.start_moving('forward', ${p.v})
        inicio = time.ticks_ms()
        while seguir() and not en_el_borde() and time.ticks_diff(time.ticks_ms(), inicio) < 4000:
            time.sleep(0.01)
        motion.stop_moving()
        if not seguir():
            return
        motion.move_raw_position(-100, 50, True)
        motion.move_raw_angle(120, 50, True)
`) },
  { id: 'mandala', group: 'mover', name: 'Mandala', text: 'Con el rotulador puesto, repite una figura girándola un poco cada vez.',
    params: [{ key: 'n', label: 'Lados', min: 3, max: 8, step: 1, def: 4, unit: '' }, { key: 'm', label: 'Repeticiones', min: 3, max: 18, step: 1, def: 8, unit: '' }, { key: 'l', label: 'Longitud del lado', min: 2, max: 12, step: 1, def: 6, unit: 'cm' }],
    code: p => wrap('Mandala', `
def programa():
    total = 0
    for figura in range(${p.m}):
        for lado in range(${p.n}):
            if not seguir():
                return
            motion.move_raw_position(${p.l * 10}, 40, True)
            # Cada figura da una vuelta y avanza un poco para la siguiente
            objetivo = 360 * figura + 360 * (lado + 1) // ${p.n}
            if lado == ${p.n - 1}:
                objetivo += 360 * (figura + 1) // ${p.m}
            else:
                objetivo += 360 * figura // ${p.m}
            motion.move_raw_angle(objetivo - total, 40, True)
            total = objetivo
`) },
  { id: 'mascota', group: 'mover', name: 'Mascota', text: 'Se asusta con los ruidos, se alegra si acercas la mano, se duerme a oscuras y se aburre si no le haces caso.',
    params: [{ key: 't', label: 'Se aburre a los', min: 5, max: 60, step: 5, def: 15, unit: 's' }],
    code: p => wrap('Mascota', `
${DISTANCIA}
def programa():
    ultima = time.ticks_ms()
    while seguir():
        if sensor.loudness() > 75:
            action.emotion('surprised')
        elif distancia() < 10:
            action.emotion(random.choice(('happy', 'joyful', 'proud')))
        elif sensor.get_brightness('left') < 4 and sensor.get_brightness('right') < 4:
            action.emotion('sleepy')
        elif time.ticks_diff(time.ticks_ms(), ultima) > ${p.t * 1000}:
            if random.randint(0, 1):
                action.behavior('look around')
            else:
                action.emotion('fatigued')
        else:
            time.sleep(0.05)
            continue
        ultima = time.ticks_ms()
        if not espera(1):
            return
`, { imports: 'import random' }) },
  { id: 'nave', group: 'juegos', name: 'Nave y meteoritos', text: 'Un videojuego en su pantalla. Acerca o aleja la mano para subir y bajar la nave, y esquiva los meteoritos.',
    params: [{ key: 'v', label: 'Dificultad', min: 1, max: 5, step: 1, def: 2, unit: '' }],
    code: p => wrap('Nave y meteoritos', `
${DISTANCIA}
def programa():
    nave = 4
    meteoritos = []
    puntos = 0
    turno = 0
    led_matrix.clear()
    led_matrix.set_pixel(1, nave, 100)
    while seguir():
        d = distancia()
        if d < 40:
            nueva = max(0, min(7, 7 - int((d - 5) // 3)))
            if nueva != nave:
                led_matrix.set_pixel(1, nave, 0)
                nave = nueva
                led_matrix.set_pixel(1, nave, 100)
        quedan = []
        for x, y in meteoritos:
            led_matrix.set_pixel(x, y, 0)
            x -= 1
            if x == 1 and y == nave:
                leds.show_all(255, 0, 0)
                audio.play_tone(40, 1)
                led_matrix.write(str(puntos))
                return
            if x >= 0:
                led_matrix.set_pixel(x, y, 60)
                quedan.append((x, y))
            else:
                puntos += 1
        meteoritos = quedan
        if turno % ${7 - p.v} == 0:
            y = random.randint(0, 7)
            led_matrix.set_pixel(15, y, 60)
            meteoritos.append((15, y))
        turno += 1
        time.sleep(max(0.04, ${(0.24 - p.v * 0.03).toFixed(2)} - puntos * 0.002))
`, { imports: 'import random' }) },
  { id: 'reflejos', group: 'juegos', name: 'Reflejos', text: 'Pulsa el botón cuadrado en cuanto se ponga verde. Al final enseña tu mejor tiempo en milésimas.',
    params: [{ key: 'n', label: 'Rondas', min: 1, max: 10, step: 1, def: 5, unit: '' }],
    code: p => wrap('Reflejos', `
def programa():
    mejor = 3000
    for ronda in range(${p.n}):
        leds.show_all(120, 0, 0)
        if not espera(random.randint(15, 50) / 10):
            return
        if button.is_pressed('square'):
            # Demasiado pronto: ronda perdida
            audio.play_tone(40, 0.5)
            continue
        leds.show_all(0, 200, 0)
        inicio = time.ticks_ms()
        while not button.is_pressed('square') and time.ticks_diff(time.ticks_ms(), inicio) < 3000:
            if not seguir():
                return
            time.sleep(0.002)
        tardado = time.ticks_diff(time.ticks_ms(), inicio)
        if tardado < mejor:
            mejor = tardado
            audio.play_tone(79, 0.3)
        else:
            audio.play_tone(60, 0.3)
        while button.is_pressed('square') and seguir():
            time.sleep(0.02)
    leds.show_all(0, 0, 200)
    if mejor < 3000:
        led_matrix.write(str(mejor))
`, { imports: 'import random' }) },
  { id: 'ritmo', group: 'juegos', name: 'Repite el ritmo', text: 'Escucha los golpes, unos seguidos y otros separados, y repítelos con el botón cuadrado. Cada acierto añade uno.',
    params: [{ key: 'n', label: 'Golpes al empezar', min: 3, max: 7, step: 1, def: 3, unit: '' }],
    code: p => wrap('Repite el ritmo', `
def golpe():
    leds.show_all(0, 0, 255)
    audio.play_tone(67, 0.1)
    leds.show_all(0, 0, 0)

def pulsacion():
    # Devuelve cuando se ha pulsado, o None si se tarda demasiado
    inicio = time.ticks_ms()
    while not button.is_pressed('square'):
        if not seguir() or time.ticks_diff(time.ticks_ms(), inicio) > 4000:
            return None
        time.sleep(0.005)
    cuando = time.ticks_ms()
    leds.show_all(0, 120, 120)
    while button.is_pressed('square') and seguir():
        time.sleep(0.005)
    leds.show_all(0, 0, 0)
    return cuando

def programa():
    pausas = ${p.n - 1}
    while seguir():
        ritmo = [random.randint(0, 1) for i in range(pausas)]
        # Hacen falta las dos clases de pausa para poder compararlas
        ritmo[0] = 1 - ritmo[-1]
        golpe()
        for larga in ritmo:
            if not espera(0.9 if larga else 0.25):
                return
            golpe()
        momentos = []
        for i in range(pausas + 1):
            cuando = pulsacion()
            if cuando is None:
                break
            momentos.append(cuando)
        if not seguir():
            return
        cortas = []
        largas = []
        for i in range(len(momentos) - 1):
            (largas if ritmo[i] else cortas).append(time.ticks_diff(momentos[i + 1], momentos[i]))
        # Cuenta la forma del ritmo, no la velocidad
        if len(momentos) == pausas + 1 and max(cortas) * 1.3 < min(largas):
            leds.show_all(0, 200, 0)
            audio.play_tone(76, 0.2)
            audio.play_tone(84, 0.3)
            pausas = min(pausas + 1, 9)
        else:
            leds.show_all(200, 0, 0)
            audio.play_tone(43, 0.6)
            pausas = ${p.n - 1}
        if not espera(1.5):
            return
`, { imports: 'import random' }) },
  { id: 'patata', group: 'juegos', name: 'Patata caliente', text: 'Pasaos el robot en corro. Pierde quien lo tenga cuando suene la bocina.',
    params: [{ key: 'a', label: 'Duración mínima', min: 5, max: 20, step: 1, def: 8, unit: 's' }, { key: 'b', label: 'Duración máxima', min: 21, max: 90, step: 1, def: 35, unit: 's' }],
    code: p => wrap('Patata caliente', `
def programa():
    dura = random.randint(${p.a}, ${p.b}) * 1000
    inicio = time.ticks_ms()
    encendida = False
    while time.ticks_diff(time.ticks_ms(), inicio) < dura:
        encendida = not encendida
        if encendida:
            leds.show_all(200, 60, 0)
            audio.play_tone(random.randint(60, 72), 0.1)
        else:
            leds.show_all(0, 0, 0)
        # El ritmo es al azar para que no se adivine el final
        if not espera(random.randint(8, 50) / 100):
            return
    leds.show_all(255, 0, 0)
    audio.effect('boat whistle', True)
`, { imports: 'import random' }) },
  { id: 'botella', group: 'juegos', name: 'Botella loca', text: 'Sentaos alrededor. Gira y se para señalando a alguien al azar.',
    params: [{ key: 'n', label: 'Vueltas como mucho', min: 2, max: 8, step: 1, def: 4, unit: '' }, speed(80)],
    code: p => wrap('Botella loca', `
def programa():
    leds.show_all(120, 0, 200)
    angulo = random.randint(360, ${p.n * 360})
    if random.randint(0, 1):
        angulo = -angulo
    motion.move_raw_angle(angulo, ${p.v}, True)
    for i in range(4):
        if not seguir():
            return
        leds.show_all(0, 200, 0)
        audio.play_tone(72 + i * 2, 0.15)
        leds.show_all(0, 0, 0)
        time.sleep(0.1)
`, { imports: 'import random' }) },
  { id: 'adivino', group: 'juegos', name: 'Adivino', text: 'Hazle una pregunta de sí o no y pulsa el botón cuadrado. La respuesta sale en su pantalla.',
    params: [],
    code: () => wrap('Adivino', `
respuestas = ('SI', 'NO', 'QUIZA', 'CLARO', 'NI HABLAR', 'PRONTO', 'OTRA VEZ')

def programa():
    while seguir():
        leds.show_all(60, 0, 120)
        if button.is_pressed('square'):
            for i in range(6):
                leds.show_all(random.randint(0, 255), random.randint(0, 255), random.randint(0, 255))
                audio.play_tone(random.randint(60, 84), 0.1)
            led_matrix.write(random.choice(respuestas))
        time.sleep(0.05)
`, { imports: 'import random' }) },
  { id: 'dado', group: 'juegos', name: 'Dado', text: 'Pulsa el botón cuadrado para tirar el dado en su pantalla.',
    params: [],
    code: () => wrap('Dado', `
esquinas = ((5, 1), (10, 6), (10, 1), (5, 6), (5, 3), (10, 3))

def pinta(n):
    led_matrix.clear()
    if n % 2:
        led_matrix.set_pixel(7, 3, 100)
    for x, y in esquinas[:n // 2 * 2]:
        led_matrix.set_pixel(x, y, 100)

def programa():
    pinta(random.randint(1, 6))
    while seguir():
        if button.is_pressed('square'):
            for i in range(8):
                pinta(random.randint(1, 6))
                audio.play_tone(60 + i, 0.05)
                if not espera(0.04 + i * 0.03):
                    return
            leds.show_all(0, 150, 0)
            audio.play_tone(79, 0.3)
            leds.show_all(0, 0, 0)
        time.sleep(0.03)
`, { imports: 'import random' }) },
  { id: 'theremin', group: 'musica', name: 'Theremín', text: 'Toca música en el aire: cuanto más cerca pones la mano, más agudo suena.',
    params: [{ key: 'c', label: 'Centímetros por nota', min: 2, max: 6, step: 1, def: 3, unit: 'cm' }],
    code: p => wrap('Theremin', `
${DISTANCIA}
# Escala pentatonica: suene lo que suene, queda bien
notas = (84, 81, 79, 76, 74, 72, 69, 67, 64, 62, 60)

def programa():
    while seguir():
        i = int(distancia() // ${p.c})
        if i < len(notas):
            leds.show_all(255 - i * 25, 0, i * 25)
            audio.play_tone(notas[i], 0.2)
        else:
            leds.show_all(0, 0, 0)
            time.sleep(0.03)
`) },
  { id: 'vumetro', group: 'musica', name: 'Luces de discoteca', text: 'Ponle música: la pantalla y las luces se mueven con el volumen.',
    params: [{ key: 's', label: 'Sensibilidad', min: 1, max: 5, step: 1, def: 2, unit: '' }],
    code: p => wrap('Luces de discoteca', `
def programa():
    antes = 0
    led_matrix.clear()
    while seguir():
        nivel = max(0, min(16, int(sensor.loudness() * ${p.s} * 16 // 100)))
        # Solo repinta las columnas que cambian
        for x in range(min(antes, nivel), max(antes, nivel)):
            for y in range(4 - x // 4, 8):
                led_matrix.set_pixel(x, y, 100 if nivel > antes else 0)
        antes = nivel
        if nivel > 11:
            leds.show_all(255, 0, 60)
        elif nivel > 5:
            leds.show_all(200, 120, 0)
        else:
            leds.show_all(0, nivel * 20, 80)
        time.sleep(0.03)
`) },
  { id: 'partitura', group: 'musica', name: 'Partitura de colores', text: 'Pinta tiras rojas, amarillas, verdes, azules y moradas en un papel largo. El robot las recorre y toca una nota por cada una.',
    params: [speed(20), { key: 't', label: 'Tiempo máximo', min: 5, max: 60, step: 5, def: 20, unit: 's' }],
    code: p => wrap('Partitura de colores', `
notas = {'red': 60, 'yellow': 64, 'green': 67, 'blue': 72, 'purple': 76}

def programa():
    ultimo = None
    motion.start_moving('forward', ${p.v})
    inicio = time.ticks_ms()
    while seguir() and time.ticks_diff(time.ticks_ms(), inicio) < ${p.t * 1000}:
        visto = None
        for color in notas:
            if sensor.is_color_detected(color):
                visto = color
                break
        if visto and visto != ultimo:
            audio.play_tone(notas[visto], 0.3)
        ultimo = visto
        time.sleep(0.02)
`) },
  { id: 'ventilador', group: 'lego', name: 'Ventilador inteligente', text: 'Acércate y sopla más fuerte. Si te vas, se apaga.',
    build: 'Pon una hélice de LEGO, o unas aspas hechas con placas, en el eje del motor, y sujeta el motor en alto para que gire libre.',
    params: [{ key: 'd', label: 'Alcance', min: 15, max: 60, step: 5, def: 40, unit: 'cm' }],
    code: p => wrap('Ventilador inteligente', `
${DISTANCIA}
def programa():
    antes = 0
    while seguir():
        d = distancia()
        # De 100 por ciento muy cerca a 40 en el limite
        potencia = 100 - int(d * 60 // ${p.d}) if d < ${p.d} else 0
        if abs(potencia - antes) > 5 or (potencia == 0 and antes):
            lego_motor.run(potencia)
            leds.show_all(0, potencia, potencia * 2)
            antes = potencia
        if not espera(0.1):
            return
`, { motor: true }) },
  { id: 'puerta', group: 'lego', name: 'Puerta automática', text: 'Se abre cuando alguien se acerca y se cierra cuando se va.',
    build: 'Une al eje del motor un brazo largo que haga de barrera, o un piñón que mueva una puerta corredera sobre una cremallera. Empieza con ella cerrada.',
    params: [{ key: 'd', label: 'Se abre a', min: 8, max: 40, step: 1, def: 20, unit: 'cm' }, POWER(60), TIME('Tiempo de apertura', 0.4)],
    code: p => wrap('Puerta automatica', `
${DISTANCIA}
def mueve(potencia):
    lego_motor.run(potencia)
    sigue = espera(${p.t})
    lego_motor.run(0)
    return sigue

def programa():
    while seguir():
        leds.show_all(120, 0, 0)
        if distancia() < ${p.d}:
            leds.show_all(0, 150, 0)
            audio.play_tone(72, 0.2)
            if not mueve(${p.v}):
                return
            # No se cierra mientras haya alguien delante
            while distancia() < ${p.d}:
                if not espera(0.2):
                    return
            if not espera(1.5):
                return
            if not mueve(-${p.v}):
                return
        time.sleep(0.05)
`, { motor: true }) },
  { id: 'peonzas', group: 'lego', name: 'Lanzapeonzas', text: 'Cuenta atrás con luces y lanza la peonza a toda velocidad.',
    build: 'Coloca el motor con el eje hacia abajo. Haz la peonza con una rueda y un eje corto que encaje sin apretar. Un engranaje grande en el motor que mueva uno pequeño la hará girar más rápido.',
    params: [TIME('Tiempo de giro', 2)],
    code: p => wrap('Lanzapeonzas', `
def programa():
    for r, g in ((200, 0), (200, 90), (120, 150)):
        leds.show_all(r, g, 0)
        audio.play_tone(60, 0.2)
        if not espera(0.8):
            return
    leds.show_all(0, 255, 0)
    audio.play_tone(84, 0.2)
    lego_motor.run(100)
    if not espera(${p.t}):
        return
    lego_motor.run(0)
`, { motor: true }) },
  { id: 'barco', group: 'lego', name: 'Barco pirata', text: 'Atracción de feria: se balancea cada vez más fuerte, con música, y luego se calma.',
    build: 'Cuelga un barco de un eje alto entre dos torres y une ese eje al motor. Deja sitio para que oscile a los dos lados.',
    params: [POWER(60), TIME('Balanceo más largo', 0.5)],
    code: p => wrap('Barco pirata', `
def programa():
    audio.sing('parade of the wooden soldiers', False)
    sentido = 1
    for paso in (2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 10, 10, 9, 8, 7, 6, 5, 4, 3, 2):
        leds.show_all(paso * 20, 0, 200 - paso * 20)
        lego_motor.run(${p.v} * sentido)
        if not espera(${p.t} * paso / 10):
            return
        lego_motor.run(0)
        if not espera(0.15):
            return
        sentido = -sentido
`, { motor: true }) },
  { id: 'tiovivo', group: 'lego', name: 'Tiovivo', text: 'Arranca despacio, da vueltas con música y luces, y frena con suavidad.',
    build: 'Monta una plataforma redonda sobre un eje vertical. Un engranaje pequeño en el motor que mueva uno grande bajo la plataforma la hará girar despacio y con fuerza.',
    params: [POWER(60), { key: 't', label: 'Duración', min: 5, max: 60, step: 5, def: 20, unit: 's' }],
    code: p => wrap('Tiovivo', `
colores = ((200, 0, 0), (200, 120, 0), (0, 200, 0), (0, 120, 200), (120, 0, 200))

def programa():
    audio.sing('jingle bells', False)
    for potencia in range(30, ${p.v}, 5):
        lego_motor.run(potencia)
        if not espera(0.3):
            return
    lego_motor.run(${p.v})
    for i in range(${p.t * 2}):
        r, g, b = colores[i % len(colores)]
        leds.show_all(r, g, b)
        if not espera(0.5):
            return
    for potencia in range(${p.v}, 25, -5):
        lego_motor.run(potencia)
        if not espera(0.3):
            return
`, { motor: true }) },
  { id: 'garra', group: 'lego', name: 'Garra recogedora', text: 'Avanza hasta un objeto, lo agarra, da media vuelta, se lo lleva y lo suelta.',
    build: 'Haz una pinza con dos brazos unidos por engranajes en la parte delantera, sin tapar el sensor de distancia. Con un tornillo sin fin la pinza no se abrirá sola. Empieza con ella abierta.',
    params: [{ key: 'd', label: 'Agarra a', min: 4, max: 15, step: 1, def: 7, unit: 'cm' }, POWER(70), TIME('Tiempo de cierre', 0.6)],
    code: p => wrap('Garra recogedora', `
${DISTANCIA}
def pinza(potencia):
    lego_motor.run(potencia)
    sigue = espera(${p.t})
    lego_motor.run(0)
    return sigue

def programa():
    leds.show_all(0, 0, 150)
    motion.start_moving('forward', 25)
    inicio = time.ticks_ms()
    while distancia() > ${p.d}:
        if not seguir():
            return
        if time.ticks_diff(time.ticks_ms(), inicio) > 6000:
            # No ha encontrado nada
            motion.stop_moving()
            action.emotion('sad')
            return
        time.sleep(0.02)
    motion.stop_moving()
    if not pinza(${p.v}):
        return
    leds.show_all(0, 150, 0)
    motion.move_raw_angle(180, 40, True)
    if not seguir():
        return
    motion.move_raw_position(200, 40, True)
    if not pinza(-${p.v}):
        return
    motion.move_raw_position(-80, 40, True)
    audio.play_tone(79, 0.4)
`, { motor: true }) },
  { id: 'catapulta', group: 'lego', name: 'Catapulta a palmadas', text: 'Da una palmada y dispara. Luego baja el brazo para volver a cargar.',
    build: 'Pon un brazo largo en el eje del motor con una cuchara o una placa hueca en la punta. Dispara bolitas de papel y nunca hacia la cara.',
    params: [{ key: 'r', label: 'Ruido necesario', min: 20, max: 95, step: 5, def: 60, unit: '' }, TIME('Tiempo de disparo', 0.2)],
    code: p => wrap('Catapulta a palmadas', `
def programa():
    while seguir():
        leds.show_all(0, 150, 0)
        if sensor.loudness() > ${p.r}:
            leds.show_all(255, 0, 0)
            lego_motor.run(100)
            sigue = espera(${p.t})
            lego_motor.run(0)
            if not sigue or not espera(0.6):
                return
            # Baja mas despacio y durante mas tiempo
            lego_motor.run(-50)
            sigue = espera(${(p.t * 2).toFixed(1)})
            lego_motor.run(0)
            if not sigue or not espera(1):
                return
        time.sleep(0.02)
`, { motor: true }) },
  { id: 'grua', group: 'lego', name: 'Grúa', text: 'El botón cuadrado sube la carga, la para, la baja y la vuelve a parar.',
    build: 'Enrolla un hilo con un gancho en un carrete unido al motor y pásalo por una polea en lo alto de una torre. Un engranaje pequeño que mueva uno grande dará más fuerza.',
    params: [POWER(70)],
    code: p => wrap('Grua', `
pasos = ((${p.v}, 0, 150, 0), (0, 0, 0, 120), (-${p.v}, 200, 90, 0), (0, 0, 0, 120))

def programa():
    i = 3
    leds.show_all(0, 0, 120)
    while seguir():
        if button.is_pressed('square'):
            i = (i + 1) % 4
            potencia, r, g, b = pasos[i]
            lego_motor.run(potencia)
            leds.show_all(r, g, b)
            while button.is_pressed('square') and seguir():
                time.sleep(0.02)
        time.sleep(0.02)
`, { motor: true }) },
  { id: 'baterista', group: 'lego', name: 'Baterista', text: 'Golpea un tambor con un ritmo distinto cada compás.',
    build: 'Pon en el eje del motor un brazo ligero con una pieza redonda en la punta y coloca debajo una caja o una lata. El brazo debe rozarla al bajar.',
    params: [{ key: 'b', label: 'Velocidad del ritmo', min: 60, max: 150, step: 5, def: 90, unit: 'ppm' }, POWER(80)],
    code: p => wrap('Baterista', `
ritmos = ((1, 0, 1, 0, 1, 0, 1, 1), (1, 0, 0, 1, 0, 0, 1, 0), (1, 1, 0, 1, 1, 0, 1, 0), (1, 0, 1, 1, 0, 1, 1, 0))

def programa():
    tiempo = ${(30 / p.b).toFixed(3)}
    while seguir():
        for golpe in random.choice(ritmos):
            if golpe:
                leds.show_all(200, 0, 100)
                lego_motor.run(${p.v})
                time.sleep(0.07)
                lego_motor.run(-${p.v})
                time.sleep(0.07)
                lego_motor.run(0)
                leds.show_all(0, 0, 0)
                pausa = tiempo - 0.14
            else:
                pausa = tiempo
            if not espera(pausa):
                return
`, { motor: true, imports: 'import random' }) },
  { id: 'golosinas', group: 'lego', name: 'Máquina de golosinas', text: 'Pasa una tarjeta verde bajo el robot para pagar y te da una golosina.',
    build: 'Haz una rueda con huecos en el eje del motor, debajo de un depósito, para que cada giro deje caer una pieza. El sensor de color está debajo del robot: déjale un hueco para la tarjeta.',
    params: [POWER(60), TIME('Tiempo de giro', 0.4)],
    code: p => wrap('Maquina de golosinas', `
def programa():
    while seguir():
        leds.show_all(0, 0, 120)
        if sensor.is_color_detected('green'):
            leds.show_all(0, 200, 0)
            for nota in (72, 76, 79):
                audio.play_tone(nota, 0.15)
            lego_motor.run(${p.v})
            sigue = espera(${p.t})
            lego_motor.run(0)
            if not sigue:
                return
            # Una tarjeta, una golosina: hay que retirarla para volver a pagar
            while sensor.is_color_detected('green'):
                if not espera(0.2):
                    return
            if not espera(1):
                return
        time.sleep(0.05)
`, { motor: true }) },
];

// Módulo propio, con las mismas funciones que el oficial. Su versión es menor
// para que la web oficial pueda volver a instalar el suyo.
export const MOTOR_MODULE = `${MARK}: modulo del motor del kit
import machine

version = 1.0
pwm1 = None
pwm2 = None

def get_version():
    return version

def _pin(numero, potencia):
    pin = machine.Pin(numero, machine.Pin.OUT)
    machine.PWM(pin).deinit()
    pwm = machine.PWM(pin)
    pwm.freq(20000)
    pwm.duty(potencia * 1023 // 100)
    return pwm

def init():
    run(0)

def run(speed):
    global pwm1, pwm2
    speed = max(-100, min(100, int(speed)))
    pwm1 = _pin(7, max(speed, 0))
    pwm2 = _pin(11, max(-speed, 0))
`;

// moves: [giro en grados (positivo = izquierda), avance en mm]
// Los dibujos largos van en texto, 4 letras por tramo, para no llenar la memoria del robot.
const pair = n => String.fromCharCode(48 + Math.floor(n / 40), 48 + n % 40);
const packed = moves => `datos = (
${(moves.map(m => pair(m[0] + 400) + pair(m[1])).join('').match(/.{1,80}/g) ?? []).map(t => `    '${t}',`).join('\n')}
)

def numero(t, i):
    return (ord(t[i]) - 48) * 40 + ord(t[i + 1]) - 48

def tramos():
    for t in datos:
        for i in range(0, len(t), 4):
            yield numero(t, i) - 400, numero(t, i + 2)`;
const listed = moves => `pasos = (
${moves.map(m => `    (${m[0]}, ${m[1]}),`).join('\n')}
)

def tramos():
    return pasos`;
// Al acabar solo hay luces y sonido: si se moviera, el rotulador estropearía el dibujo.
export const FANFARE = [[67, 0.25, 255, 0, 0], [67, 0.25, 255, 140, 0], [67, 0.25, 0, 200, 0], [72, 0.5, 0, 120, 255], [67, 0.25, 140, 0, 255], [72, 1, 255, 255, 255]];
export const drawing = (moves, v) => wrap('Dibujo', `
${moves.length > 200 ? packed(moves) : listed(moves)}

def programa():
    for giro, avance in tramos():
        if not seguir():
            return
        if giro:
            motion.move_raw_angle(giro, ${v}, True)
        if not seguir():
            return
        motion.move_raw_position(avance, ${v}, True)
    # Celebracion sin moverse, para no estropear el dibujo
    for nota, tiempos, r, g, b in (${FANFARE.map(n => `(${n.join(', ')})`).join(', ')}):
        if not seguir():
            return
        leds.show_all(r, g, b)
        audio.play_tone(nota, tiempos)
`);

export const TEMPLATE = wrap('Mi programa', `
def programa():
    leds.show_all(0, 0, 255)
    motion.move_position('forward', 10, 'cm')
    if not espera(1):
        return
    led_matrix.write('Hola')
`);

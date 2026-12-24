// Programas de MicroPython que se graban en el robot.
// Triángulo: empezar. Círculo (mantener): parar.
export const MARK = '# vincibot-web';

const wrap = (name, body, imports = '') => `${MARK}: ${name}
# Triangulo: empezar. Circulo (mantener): parar.
import time
${imports}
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
        motion.stop_moving()
        leds.show_all(0, 0, 0)
        led_matrix.clear()
        activo = False
`;
const speed = (def = 40) => ({ key: 'v', label: 'Velocidad', min: 20, max: 100, step: 5, def, unit: '%' });

export const PROGRAMS = [
  { id: 'obstaculos', name: 'Esquivar obstáculos', text: 'Avanza y gira cuando encuentra algo delante.',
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
  { id: 'linea', name: 'Seguir una línea', text: 'Sigue una línea negra sobre fondo claro. Colócalo encima antes de empezar.',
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
  { id: 'figuras', name: 'Dibujar figuras', text: 'Recorre un polígono: con 3 lados un triángulo, con 4 un cuadrado.',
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
  { id: 'baile', name: 'Baile', text: 'Bailes, caras y luces, uno detrás de otro.',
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
  { id: 'semaforo', name: 'Semáforo', text: 'Avanza en verde, va despacio en amarillo y se para en rojo.',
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
  { id: 'alarma', name: 'Alarma', text: 'Vigila quieto y hace sonar la sirena si algo se acerca.',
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
  { id: 'colores', name: 'Detector de colores', text: 'Enciende las luces del color que ve debajo y toca una nota distinta.',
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
  { id: 'lampara', name: 'Luz nocturna', text: 'Se enciende sola cuando la habitación se queda a oscuras.',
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
  { id: 'musica', name: 'Caja de música', text: 'Toca canciones con luces de colores.',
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
  { id: 'palmas', name: 'Obedece a las palmas', text: 'Una palmada y avanza; otra y se para.',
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
  { id: 'mando', name: 'Mando infrarrojo', text: 'Conduce con el mando oficial: flechas para moverte, 1, 2 y 3 para la velocidad, y las teclas de luz, música y baile.',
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
  { id: 'motor', name: 'Motor del kit', text: 'Mueve el motor del Creator Kit a un lado y a otro. Antes, comprueba en Robot que se mueve.',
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
`, 'import extention.lego_motor as lego_motor') },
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
export const drawing = (moves, v) => wrap('Dibujo', `
pasos = (
${moves.map(m => `    (${m[0]}, ${m[1]}),`).join('\n')}
)

def programa():
    for giro, avance in pasos:
        if not seguir():
            return
        if giro:
            motion.move_raw_angle(giro, ${v}, True)
        if not seguir():
            return
        motion.move_raw_position(avance, ${v}, True)
`);

export const TEMPLATE = wrap('Mi programa', `
def programa():
    leds.show_all(0, 0, 255)
    motion.move_position('forward', 10, 'cm')
    if not espera(1):
        return
    led_matrix.write('Hola')
`);

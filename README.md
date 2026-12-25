# vincibot

Página web no oficial para programar y manejar un robot VinciBot por Bluetooth desde Chrome (Android u ordenador), sin la app del fabricante.

- `docs/index.html`: la página (programas, mando, editor y diagnóstico)
- `docs/trazo.js`: convierte un dibujo hecho con el dedo en giros y avances
- `docs/imagen.js`: convierte una imagen en un solo trazo continuo
- `docs/tiempo.js`: aprende lo que tarda el robot y calcula la duración
- `docs/programas.js`: programas en MicroPython
- `docs/vinci.js`: conexión y protocolo
- `tests/`: pruebas sin robot (`node --test`, `python tests/programas.py`, `python tests/mando.py` y `python tests/ritmo.py`)

El protocolo Bluetooth procede de [Dronakurl/vincibot](https://github.com/Dronakurl/vincibot) (MIT). VinciBot y MatataStudio son marcas de sus propietarios.

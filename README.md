# vincibot

Página web no oficial para programar y manejar un robot VinciBot por Bluetooth desde Chrome (Android u ordenador), sin la app del fabricante.

- `docs/index.html`: la página (programas, mando, editor y diagnóstico)
- `docs/programas.js`: programas en MicroPython
- `docs/vinci.js`: conexión y protocolo
- `tests/`: pruebas sin robot (`node --test`, `python tests/programas.py` y `python tests/mando.py`)

El protocolo Bluetooth procede de [Dronakurl/vincibot](https://github.com/Dronakurl/vincibot) (MIT). VinciBot y MatataStudio son marcas de sus propietarios.

"""Brisa PCB v0.5, una sola cara: única fuente de verdad de piezas, conexiones, posiciones y pistas.

La usan make_footprints.py, generate_schematic.py y generate_pcb.py. Medidas en milímetros,
x hacia la derecha e y hacia abajo, siempre vista desde ARRIBA (lado de las piezas).
Todo el cobre va en la cara de ABAJO. La forma y el sitio del LED, el receptor, los enchufes,
el USB y los tornillos salen de la carcasa (hardware/carcasa): borde de arriba = parte de atrás.
"""

# ESP32 DevKit V1 (30 pines). Pin 1 = lado de la antena, pin 15 = lado del USB.
ESP_LEFT = ["D23", "D22", "TX0", "RX0", "D21", "D19", "D18", "D5", "TX2", "RX2",
            "D4", "D2", "D15", "GND", "3V3"]
ESP_RIGHT = ["EN", "VP", "VN", "D34", "D35", "D32", "D33", "D25", "D26", "D27",
             "D14", "D12", "D13", "GND", "VIN"]
ESP_NETS_LEFT = {"D23": "IR_TX", "D22": "I2C_SCL", "D21": "I2C_SDA", "D4": "ONEWIRE",
                 "GND": "GND", "3V3": "+3V3"}
ESP_NETS_RIGHT = {"D27": "IR_RX", "GND": "GND", "VIN": "+5V"}

# Huellas propias (brisa.pretty): (huella original de KiCad, tamaño del pad [ancho, alto]).
# Son las de KiCad con pads más grandes y cobre solo abajo, para taller local y soldadura a mano.
FOOTPRINTS = {
    "R_P10": ("Resistor_THT:R_Axial_DIN0207_L6.3mm_D2.5mm_P10.16mm_Horizontal", (2.4, 2.4)),
    "C_P5": ("Capacitor_THT:C_Disc_D5.0mm_W2.5mm_P5.00mm", (2.4, 2.4)),
    "CP_D6.3": ("Capacitor_THT:CP_Radial_D6.3mm_P2.50mm", (1.7, 2.6)),
    "LED_D5": ("LED_THT:LED_D5.0mm", (1.8, 2.6)),
    "TO92": ("Package_TO_SOT_THT:TO-92_Inline_Wide", (1.7, 2.6)),
    "VS1838B": ("OptoDevice:Vishay_MOLD-3Pin", (1.8, 2.6)),
    "SOCKET_15": ("Connector_PinSocket_2.54mm:PinSocket_1x15_P2.54mm_Vertical", (2.6, 1.7)),
    "PLUG_3": ("Connector_Phoenix_MC:PhoenixContact_MC_1,5_3-G-3.81_1x03_P3.81mm_Horizontal", (2.2, 3.4)),
    "SOCKET_4": ("Connector_PinSocket_2.54mm:PinSocket_1x04_P2.54mm_Vertical", (2.6, 1.7)),
    "TESTPOINT": ("TestPoint:TestPoint_Loop_D2.50mm_Drill1.0mm", (2.6, 2.6)),
}
HOLE_FP = "MountingHole:MountingHole_3.2mm_M3"

# ref: (símbolo, valor, huella, {pata: red}, sin_poblar, descripción)
PARTS = {
    "J1": ("Connector_Generic:Conn_01x15", "ESP32 lado 3V3", "SOCKET_15",
           {str(i + 1): ESP_NETS_LEFT.get(n) for i, n in enumerate(ESP_LEFT)}, False,
           "Tira hembra para el ESP32 DevKit V1 (D23 a 3V3)"),
    "J2": ("Connector_Generic:Conn_01x15", "ESP32 lado VIN", "SOCKET_15",
           {str(i + 1): ESP_NETS_RIGHT.get(n) for i, n in enumerate(ESP_RIGHT)}, False,
           "Tira hembra para el ESP32 DevKit V1 (EN a VIN)"),
    "U1": ("Interface_Optical:TSOP382xx", "VS1838B", "VS1838B",
           {"1": "IR_RX", "2": "GND", "3": "+3V3"}, False, "Receptor IR 38 kHz"),
    "C1": ("Device:C", "100nF", "C_P5", {"1": "GND", "2": "+3V3"}, False,
           "Desacople del receptor, pegado a U1"),
    "R1": ("Device:R", "470", "R_P10", {"1": "IR_TX", "2": "IR_BASE"}, False,
           "Resistencia de base (unos 5,5 mA)"),
    "R2": ("Device:R", "10k", "R_P10", {"1": "IR_BASE", "2": "GND"}, False,
           "Mantiene el LED apagado mientras arranca el ESP32"),
    "Q1": ("Transistor_BJT:Q_NPN_EBC", "2N2222A", "TO92",
           {"1": "GND", "2": "IR_BASE", "3": "LED_K"}, False, "Interruptor del LED (lado bajo)"),
    "R3": ("Device:R", "47", "R_P10", {"1": "+5V", "2": "LED_A"}, False,
           "Limita el LED a unos 70 mA; su cuerpo pasa por encima de dos pistas"),
    "D1": ("Device:LED", "IR 940nm", "LED_D5", {"1": "LED_K", "2": "LED_A"}, False,
           "LED infrarrojo (pata larga = ánodo = A)"),
    "C2": ("Device:C_Polarized", "100uF 25V", "CP_D6.3", {"1": "+5V", "2": "GND"}, False,
           "Reserva para los picos del LED"),
    "J4": ("Connector_Generic:Conn_01x04", "SHT31", "SOCKET_4",
           {"1": "+3V3", "2": "GND", "3": "I2C_SCL", "4": "I2C_SDA"}, False,
           "Tira hembra donde se enchufa el sensor morado (VIN, GND, SCL, SDA)"),
    "J5": ("Connector_Generic:Conn_01x03", "DS18B20", "PLUG_3",
           {"1": "+3V3", "2": "GND", "3": "ONEWIRE"}, False, "Enchufe de la sonda de salida de aire"),
    "R4": ("Device:R", "4.7k", "R_P10", {"1": "ONEWIRE", "2": "+3V3"}, False,
           "Pull-up de la sonda; su cuerpo pasa por encima de GND"),
    "TP1": ("Connector:TestPoint", "GND", "TESTPOINT", {"1": "GND"}, False, "Punto de prueba"),
    "TP2": ("Connector:TestPoint", "+5V", "TESTPOINT", {"1": "+5V"}, False, "Punto de prueba"),
    "TP3": ("Connector:TestPoint", "+3V3", "TESTPOINT", {"1": "+3V3"}, False, "Punto de prueba"),
}

BOARD = (78.0, 62.0)
CUT = 6.0  # esquinas cortadas a 45 grados, para la carcasa redondeada
OUTLINE = [(CUT, 0), (78 - CUT, 0), (78, CUT), (78, 62 - CUT), (78 - CUT, 62), (CUT, 62), (0, 62 - CUT), (0, CUT)]
PLACE = {
    # ESP32 al centro, USB hacia atrás (arriba) y antena hacia el frente (abajo).
    "J1": (26.3, 46.86, 180), "J2": (51.7, 46.86, 180),
    # Borde izquierdo: el SHT31 se enchufa aquí y queda volando fuera de la placa. Atrás: la sonda.
    "J4": (3.5, 39.31, 180), "J5": (66.31, 8.2, 180),
    # Izquierda: emisor, con el LED al frente.
    "R1": (19.16, 37.9, 180), "R2": (9.0, 40.95, 0), "Q1": (18.5, 44.5, 180), "D1": (14.73, 50.5, 0),
    # Derecha: sonda, reserva de 5 V y receptor al frente.
    "R4": (58.69, 12.6, 0), "C2": (59.5, 38.0, 0), "R3": (55.46, 51.0, 180),
    "C1": (60.5, 55.0, 0), "U1": (50.46, 58.0, 0),
    "TP1": (64.6, 24.0, 0), "TP2": (59.0, 28.0, 0), "TP3": (71.0, 32.0, 0),
}
HOLE_PLACE = {"H1": (6.0, 17.0), "H2": (72.0, 17.0), "H3": (6.0, 55.0), "H4": (72.0, 55.0)}

# Pistas: (red, ancho, puntos). Todas en la cara de abajo, ninguna entre dos pines vecinos.
W_POWER, W_SIGNAL = 1.0, 0.8
TRACKS = [
    # 3,3 V: baja por el borde izquierdo hasta el SHT31; por detrás va a la sonda, R4 y el receptor.
    ("+3V3", W_SIGNAL, [(26.3, 11.3), (5.5, 11.3), (1.2, 15.6), (1.2, 38.5), (2.01, 39.31), (3.5, 39.31)]),
    ("+3V3", W_POWER, [(26.3, 11.3), (34.4, 3.2), (64.2, 3.2), (66.31, 5.31), (66.31, 8.0), (67.0, 8.7),
                       (67.0, 53.5), (65.5, 55.0), (62.5, 58.0), (55.54, 58.0)]),
    ("+3V3", W_POWER, [(67.0, 12.6), (68.85, 12.6)]),
    ("+3V3", W_POWER, [(67.0, 32.0), (71.0, 32.0)]),
    # GND de la sonda, de la reserva C2 y del receptor.
    ("GND", W_POWER, [(26.3, 13.84), (28.2, 13.84), (37.14, 4.9), (60.5, 4.9), (62.5, 6.9), (62.5, 37.5),
                      (62.0, 38.0), (62.0, 53.5), (60.5, 55.0), (55.0, 55.0), (53.0, 57.0), (53.0, 58.0)]),
    ("GND", W_POWER, [(62.5, 24.0), (64.6, 24.0)]),
    # GND del emisor: sale del otro GND del ESP32, pasa por debajo de él y cierra con el receptor.
    ("GND", W_POWER, [(51.7, 13.84), (48.9, 13.84), (47.5, 15.24), (47.5, 59.0), (48.9, 60.4), (53.0, 60.4),
                      (53.0, 58.0)]),
    ("GND", W_POWER, [(47.5, 43.1), (30.6, 43.1), (29.0, 44.7), (29.0, 47.8), (27.4, 49.4), (24.2, 49.4),
                      (19.3, 44.5), (18.5, 44.5), (19.16, 43.84), (19.16, 40.95)]),
    # GND del SHT31: pasa por debajo del cuerpo de R1.
    ("GND", W_SIGNAL, [(19.16, 40.95), (15.0, 36.79), (15.0, 36.5), (14.2, 35.7), (8.0, 35.7), (6.93, 36.77),
                       (3.5, 36.77)]),
    # 5 V del USB: reserva C2 y resistencia del LED.
    ("+5V", W_POWER, [(51.7, 11.3), (53.6, 11.3), (55.7, 13.4), (55.7, 50.76), (55.46, 51.0)]),
    ("+5V", W_POWER, [(55.7, 38.0), (59.5, 38.0)]),
    ("+5V", W_POWER, [(55.7, 28.0), (59.0, 28.0)]),
    # Receptor: GPIO27.
    ("IR_RX", W_SIGNAL, [(51.7, 24.0), (49.4, 24.0), (49.4, 56.94), (50.46, 58.0)]),
    # Sonda: GPIO4.
    ("ONEWIRE", W_SIGNAL, [(26.3, 21.46), (30.0, 21.46), (43.06, 8.4), (58.29, 8.4), (58.69, 8.0), (58.69, 12.6)]),
    # SHT31: GPIO21 y GPIO22.
    ("I2C_SDA", W_SIGNAL, [(26.3, 36.7), (24.6, 36.7), (24.1, 36.2), (24.1, 32.3), (23.49, 31.69), (3.5, 31.69)]),
    ("I2C_SCL", W_SIGNAL, [(26.3, 44.32), (24.5, 44.32), (22.7, 42.52), (22.7, 35.0), (21.93, 34.23), (3.5, 34.23)]),
    # Emisor: GPIO23, base del transistor y LED.
    ("IR_TX", W_SIGNAL, [(26.3, 46.86), (24.0, 46.86), (21.4, 44.26), (21.4, 39.4), (19.9, 37.9), (19.16, 37.9)]),
    ("IR_BASE", W_SIGNAL, [(9.0, 37.9), (9.0, 41.5), (9.7, 42.2), (15.0, 42.2), (15.96, 43.16), (15.96, 44.5)]),
    ("LED_K", W_POWER, [(13.42, 44.5), (13.42, 49.19), (14.73, 50.5)]),
    ("LED_A", W_POWER, [(45.3, 51.0), (45.3, 46.0), (44.1, 44.8), (32.3, 44.8), (30.7, 46.4),
                        (30.7, 49.5), (29.1, 51.1), (17.87, 51.1), (17.27, 50.5)]),
]

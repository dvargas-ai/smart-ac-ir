"""Brisa PCB v0.1: a single source of truth for parts, nets and placement.

Used by generate_schematic.py (system Python) and generate_pcb.py (KiCad's Python),
so the schematic and the board can never disagree.
"""

# ESP32 DevKit V1 (DOIT, 30 pins). Pin 1 = antenna end, pin 15 = USB end.
ESP_LEFT = ["D23", "D22", "TX0", "RX0", "D21", "D19", "D18", "D5", "TX2", "RX2",
            "D4", "D2", "D15", "GND", "3V3"]
ESP_RIGHT = ["EN", "VP", "VN", "D34", "D35", "D32", "D33", "D25", "D26", "D27",
             "D14", "D12", "D13", "GND", "VIN"]

ESP_NETS_LEFT = {"D23": "IR_TX", "D22": "I2C_SCL", "D21": "I2C_SDA", "D4": "ONEWIRE",
                 "GND": "GND", "3V3": "+3V3"}
ESP_NETS_RIGHT = {"D27": "IR_RX", "GND": "GND", "VIN": "+5V"}

FP = {
    "R": "Resistor_THT:R_Axial_DIN0207_L6.3mm_D2.5mm_P10.16mm_Horizontal",
    "C": "Capacitor_THT:C_Disc_D5.0mm_W2.5mm_P5.00mm",
    "CP": "Capacitor_THT:CP_Radial_D5.0mm_P2.00mm",
    "LED": "LED_THT:LED_D5.0mm",
    "Q": "Package_TO_SOT_THT:TO-92_Inline_Wide",
    "IRRX": "OptoDevice:Vishay_MOLD-3Pin",
    "SOCK15": "Connector_PinSocket_2.54mm:PinSocket_1x15_P2.54mm_Vertical",
    "SOCK4": "Connector_PinSocket_2.54mm:PinSocket_1x04_P2.54mm_Vertical",
    "HDR2": "Connector_PinHeader_2.54mm:PinHeader_1x02_P2.54mm_Vertical",
    "TERM3": "TerminalBlock_Phoenix:TerminalBlock_Phoenix_MKDS-1,5-3-5.08_1x03_P5.08mm_Horizontal",
    "TP": "TestPoint:TestPoint_Loop_D2.50mm_Drill1.0mm",
    "HOLE": "MountingHole:MountingHole_3.2mm_M3",
}

# ref: (lib_id, value, footprint, {pin_number: net}, dnp, description)
PARTS = {
    "J1": ("Connector_Generic:Conn_01x15", "ESP32 lado 3V3", FP["SOCK15"],
           {str(i + 1): ESP_NETS_LEFT.get(n) for i, n in enumerate(ESP_LEFT)}, False,
           "Tira hembra para el ESP32 DevKit V1 (D23…3V3)"),
    "J2": ("Connector_Generic:Conn_01x15", "ESP32 lado VIN", FP["SOCK15"],
           {str(i + 1): ESP_NETS_RIGHT.get(n) for i, n in enumerate(ESP_RIGHT)}, False,
           "Tira hembra para el ESP32 DevKit V1 (EN…VIN)"),
    "U1": ("Interface_Optical:TSOP382xx", "VS1838B", FP["IRRX"],
           {"1": "IR_RX", "2": "GND", "3": "+3V3"}, False, "Receptor IR 38 kHz"),
    "C1": ("Device:C", "100nF", FP["C"], {"1": "+3V3", "2": "GND"}, False,
           "Desacople del receptor, pegado a U1"),
    "R1": ("Device:R", "470", FP["R"], {"1": "IR_TX", "2": "IR_BASE"}, False,
           "Resistencia de base (≈5,5 mA)"),
    "R2": ("Device:R", "10k", FP["R"], {"1": "IR_BASE", "2": "GND"}, False,
           "Pull-down: LED apagado mientras arranca el ESP32"),
    "Q1": ("Transistor_BJT:Q_NPN_EBC", "2N2222A", FP["Q"],
           {"1": "GND", "2": "IR_BASE", "3": "LED_K"}, False, "Interruptor del LED (lado bajo)"),
    "R3": ("Device:R", "47", FP["R"], {"1": "+5V", "2": "LED_A"}, False,
           "Limita el LED a ≈70 mA"),
    "D1": ("Device:LED", "IR 940nm", FP["LED"], {"1": "LED_K", "2": "LED_A"}, False,
           "LED infrarrojo (pata larga = ánodo = A)"),
    "J3": ("Connector_Generic:Conn_01x02", "LED remoto", FP["HDR2"],
           {"1": "LED_K", "2": "LED_A"}, True, "Para llevar el LED con cable (en lugar de D1)"),
    "C2": ("Device:C_Polarized", "100uF 25V", FP["CP"], {"1": "+5V", "2": "GND"}, False,
           "Reserva para los picos del LED"),
    "J4": ("Connector_Generic:Conn_01x04", "SHT31", FP["SOCK4"],
           {"1": "+3V3", "2": "GND", "3": "I2C_SCL", "4": "I2C_SDA"}, False,
           "Sensor de temperatura y humedad (Fase 2)"),
    "J5": ("Connector_Generic:Conn_01x03", "DS18B20", FP["TERM3"],
           {"1": "+3V3", "2": "ONEWIRE", "3": "GND"}, False, "Sonda de salida de aire (Fase 2)"),
    "R4": ("Device:R", "4.7k", FP["R"], {"1": "ONEWIRE", "2": "+3V3"}, False,
           "Pull-up del bus 1-Wire"),
    "R5": ("Device:R", "4.7k", FP["R"], {"1": "ONEWIRE", "2": "+3V3"}, True,
           "Pull-up extra si el cable largo falla"),
    "TP1": ("Connector:TestPoint", "GND", FP["TP"], {"1": "GND"}, False, "Punto de prueba"),
    "TP2": ("Connector:TestPoint", "+5V", FP["TP"], {"1": "+5V"}, False, "Punto de prueba"),
    "TP3": ("Connector:TestPoint", "+3V3", FP["TP"], {"1": "+3V3"}, False, "Punto de prueba"),
}
HOLES = ["H1", "H2", "H3", "H4"]

# Board placement in millimetres (x right, y down) and rotation in degrees.
BOARD = (50.0, 84.0)
PLACE = {
    # ESP32: dos tiras hembra; el módulo tapa la zona entre y = 12,6 y y = 38.
    "J1": (44.0, 38.0, 270), "J2": (44.0, 12.6, 270),
    # Receptor IR y su condensador, justo debajo del ESP32.
    "U1": (24.0, 46.0, 0), "C1": (32.0, 48.0, 270),
    # Emisor IR (lado derecho, de arriba hacia abajo): R1 -> Q1 -> LED.
    "R1": (44.0, 42.0, 270), "R2": (48.4, 52.16, 90), "Q1": (46.54, 58.0, 180),
    "R3": (23.84, 70.5, 0), "C2": (23.84, 66.0, 0),
    "D1": (36.54, 80.0, 180), "J3": (36.54, 74.0, 270),
    # Fase 2: conectores de los sensores (los sensores van con cable, lejos del ESP32).
    "J4": (38.92, 49.62, 180),
    "R4": (18.6, 42.0, 270), "R5": (15.5, 42.0, 270), "J5": (8.44, 54.24, 90),
    # Puntos de prueba para el multímetro.
    "TP1": (28.0, 60.0, 0), "TP2": (14.0, 66.0, 0), "TP3": (34.0, 60.0, 0),
}
HOLE_PLACE = {"H1": (3.5, 3.5), "H2": (46.5, 3.5), "H3": (3.5, 80.5), "H4": (46.5, 80.5)}


# ── Pistas ─────────────────────────────────────────────────────────────────
# (etapa, red, ancho en mm, puntos). Todas van por la cara de arriba (F.Cu).
# La tierra (GND) no lleva pistas: cada pata GND se une al plano de cobre de abajo.
# Etapas: 1 alimentación, 2 emisor IR, 3 receptor IR, 4 sensores de la Fase 2.
POWER_5V, POWER_3V3, LED, SIGNAL = 0.6, 0.5, 0.4, 0.3
TRACKS = [
    # 1. +5V: del pin VIN del ESP32 baja por el borde izquierdo hasta C2 y R3.
    (1, "+5V", POWER_5V, [(8.44, 12.6), (4.0, 17.04), (4.0, 64.0), (6.0, 66.0), (23.84, 66.0), (23.84, 70.5)]),
    # 1. +3V3: del pin 3V3 a la bornera y de ahí un "bus" horizontal que reparte.
    (1, "+3V3", POWER_3V3, [(8.44, 38.0), (6.0, 40.44), (6.0, 51.8), (8.44, 54.24)]),
    (1, "+3V3", POWER_3V3, [(8.44, 54.24), (10.2, 56.0), (38.92, 56.0), (38.92, 49.62)]),
    (1, "+3V3", POWER_3V3, [(15.5, 52.16), (15.5, 56.0)]),
    (1, "+3V3", POWER_3V3, [(18.6, 52.16), (18.6, 56.0)]),
    (1, "+3V3", POWER_3V3, [(29.08, 46.0), (29.08, 56.0)]),
    (1, "+3V3", POWER_3V3, [(29.08, 48.0), (32.0, 48.0)]),
    (1, "+3V3", POWER_3V3, [(34.0, 56.0), (34.0, 60.0)]),
    # 2. Emisor: GPIO23 -> R1 -> base de Q1 (con R2 a tierra) -> colector -> LED <- R3 <- 5 V.
    (2, "IR_TX", SIGNAL, [(44.0, 38.0), (44.0, 42.0)]),
    (2, "IR_BASE", SIGNAL, [(44.0, 52.16), (44.0, 58.0)]),
    (2, "IR_BASE", SIGNAL, [(48.4, 52.16), (44.0, 52.16)]),
    (2, "LED_K", LED, [(41.46, 58.0), (41.46, 74.0), (36.54, 74.0), (36.54, 80.0)]),
    (2, "LED_A", LED, [(34.0, 70.5), (34.0, 74.0), (34.0, 80.0)]),
    # 3. Receptor: GPIO27 pasa por debajo del ESP32 y entre dos pines libres hasta U1.
    (3, "IR_RX", SIGNAL, [(21.14, 12.6), (21.14, 14.5), (22.41, 15.77), (22.41, 40.6), (24.0, 42.19), (24.0, 46.0)]),
    # 4. Sensores: sonda DS18B20 (GPIO4 + R4) e I2C del SHT31 (GPIO21/22).
    (4, "ONEWIRE", SIGNAL, [(18.6, 38.0), (18.6, 42.0), (15.5, 42.0), (11.5, 46.0), (11.5, 49.16), (8.44, 49.16)]),
    (4, "I2C_SDA", SIGNAL, [(33.84, 38.0), (33.84, 42.0), (38.92, 42.0)]),
    (4, "I2C_SCL", SIGNAL, [(41.46, 38.0), (41.46, 44.54), (38.92, 44.54)]),
]
STAGES = {1: "alimentacion", 2: "emisor", 3: "receptor", 4: "sensores"}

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
           "Limita el LED a ≈70 mA (22 Ω si se pone D2)"),
    "D1": ("Device:LED", "IR 940nm", FP["LED"], {"1": "LED_MID", "2": "LED_A"}, False,
           "LED infrarrojo principal"),
    "D2": ("Device:LED", "IR 940nm", FP["LED"], {"1": "LED_K", "2": "LED_MID"}, True,
           "Segundo LED en serie (opcional, más cobertura)"),
    "JP1": ("Device:R", "Puente", FP["R"], {"1": "LED_MID", "2": "LED_K"}, False,
            "Trozo de alambre si NO se pone D2"),
    "J3": ("Connector_Generic:Conn_01x02", "LED remoto", FP["HDR2"],
           {"1": "LED_A", "2": "LED_MID"}, True, "Para llevar el LED con cable (en lugar de D1)"),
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
    "J1": (44.0, 38.0, 270), "J2": (44.0, 12.6, 270),
    "U1": (38.0, 47.0, 0), "C1": (38.0, 55.0, 0),
    "R1": (6.0, 47.0, 0), "R2": (6.0, 52.0, 0),
    "Q1": (6.0, 59.0, 0), "R3": (6.0, 66.0, 0),
    "C2": (24.0, 59.0, 0),
    "D1": (9.0, 79.0, 0), "D2": (16.0, 79.0, 0), "JP1": (6.0, 72.0, 0), "J3": (22.0, 72.0, 270),
    "J4": (46.0, 58.0, 0), "R4": (24.0, 47.0, 0), "R5": (24.0, 52.0, 0),
    "J5": (28.0, 77.0, 0),
    "TP1": (30.0, 65.0, 0), "TP2": (35.0, 65.0, 0), "TP3": (40.0, 65.0, 0),
}
HOLE_PLACE = {"H1": (3.5, 3.5), "H2": (46.5, 3.5), "H3": (3.5, 80.5), "H4": (46.5, 80.5)}

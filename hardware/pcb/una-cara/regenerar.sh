#!/usr/bin/env bash
# Regenera huellas, esquema, placa, revisiones y vistas. Uso (Git Bash): bash regenerar.sh
set -e
export PYTHONIOENCODING=utf-8
cd "$(dirname "$0")"
BIN="$LOCALAPPDATA/Programs/KiCad/10.0/bin"; N=brisa-una-cara
"$BIN/python.exe" make_footprints.py
python generate_schematic.py
"$BIN/python.exe" generate_pcb.py
"$BIN/kicad-cli.exe" sch erc $N.kicad_sch -o erc.rpt >/dev/null & 
"$BIN/kicad-cli.exe" pcb drc --schematic-parity $N.kicad_pcb -o drc.rpt >/dev/null &
"$BIN/kicad-cli.exe" pcb render --side top --zoom 0.9 -w 1500 -h 1200 -o vistas/3d-arriba.png $N.kicad_pcb >/dev/null &
"$BIN/kicad-cli.exe" pcb render --side bottom --zoom 0.9 -w 1500 -h 1200 -o vistas/3d-abajo.png $N.kicad_pcb >/dev/null &
"$BIN/kicad-cli.exe" pcb render --side top --rotate "-50,0,0" --perspective -w 1500 -h 1200 -o vistas/3d-frente.png $N.kicad_pcb >/dev/null &
"$BIN/kicad-cli.exe" pcb export svg --mode-single --page-size-mode 2 --exclude-drawing-sheet --layers B.Cu,F.Silkscreen,Edge.Cuts -o imprimir/placa-1a1.svg $N.kicad_pcb >/dev/null &
"$BIN/kicad-cli.exe" pcb export svg --mode-single --page-size-mode 2 --exclude-drawing-sheet --black-and-white --mirror --layers B.Cu,Edge.Cuts -o imprimir/cobre.svg $N.kicad_pcb >/dev/null &
"$BIN/kicad-cli.exe" sch export pdf -o vistas/esquema.pdf $N.kicad_sch >/dev/null &
"$BIN/python.exe" verificar.py > verificacion.txt &
wait
# En papel: letras negras y pistas celestes, para que se lean.
sed -i "s/#F2EDA1/#000000/g; s/#4D7FC4/#B5D3F0/g" imprimir/placa-1a1.svg
grep -h "Found\|Errors\|ERC messages" drc.rpt erc.rpt
tail -n 1 verificacion.txt

#!/bin/sh
# Copia la app de clientes a su sitio en el repositorio de Cortex (app-cliente/), sin lo que no va en git.
set -e
cd "$(dirname "$0")/.."
DEST="${1:-../cortex/app-cliente}"
mkdir -p "$DEST"
for d in build scripts test; do rm -rf "$DEST/$d"; cp -R "$d" "$DEST/$d"; done
cp main.js preload.js grabador.js radar.js xcom.js modelos.js sin-conexion.html icon.png package.json package-lock.json "$DEST"/
echo "copiado a $DEST"

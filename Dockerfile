# Node + yt-dlp + ffmpeg (para poder sacar clips desde un enlace)
FROM node:22-bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-pip ffmpeg ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && pip3 install --no-cache-dir --break-system-packages "yt-dlp[default,curl-cffi]"
WORKDIR /app
# el Python de Windows para el grabador (se monta aquí, sin Windows): quien entra en la web no tiene que instalar nada
COPY tools/python_windows.py ./tools/
RUN pip3 install --no-cache-dir --break-system-packages zstandard \
 && mkdir -p descargas \
 && (python3 tools/python_windows.py descargas/python-windows.zip || echo 'AVISO: no se pudo montar el Python de Windows; la web funciona igual y el .bat pedirá Python')
COPY package.json server.js cuentas.js ./
COPY public ./public
COPY app-files ./app-files
ENV NODE_ENV=production
CMD ["node", "server.js"]

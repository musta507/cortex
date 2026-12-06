# ---------- 1) la app de Windows: se monta aquí, sin Windows (ni wine) ----------
# Sale /out/python-windows.zip (el Python de Windows con todo lo del grabador) y /out/Cortex-Setup.exe (el instalador de la app,
# con ese Python y el grabador dentro). Si algo falla, la web se despliega igual: la página de descarga dirá «Disponible muy pronto».
FROM node:22-bookworm-slim AS app
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-pip ca-certificates unzip \
 && rm -rf /var/lib/apt/lists/* \
 && pip3 install --no-cache-dir --break-system-packages zstandard
WORKDIR /src
COPY tools/python_windows.py ./tools/
RUN mkdir -p /out \
 && (python3 tools/python_windows.py /out/python-windows.zip || (rm -f /out/python-windows.zip; echo 'AVISO: no se pudo montar el Python de Windows'))
COPY app-cliente ./app-cliente
COPY app-files/cortex_grabador.py ./app-files/
RUN cd app-cliente \
 && ( test -f /out/python-windows.zip \
   && ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci --no-audit --no-fund \
   && node scripts/preparar.js --zip /out/python-windows.zip \
   && npm run montar \
   && cp dist/Cortex-Setup.exe /out/Cortex-Setup.exe \
   || (rm -f /out/Cortex-Setup.exe; echo 'AVISO: no se pudo montar el instalador de la app; la web funciona igual') )

# ---------- 2) el servidor: Node + yt-dlp + ffmpeg (para poder sacar clips desde un enlace) ----------
FROM node:22-bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-pip ffmpeg ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && pip3 install --no-cache-dir --break-system-packages "yt-dlp[default,curl-cffi]"
WORKDIR /app
COPY --from=app /out/ ./descargas/
COPY package.json server.js cuentas.js prompts.json ./
COPY public ./public
COPY app-files ./app-files
ENV NODE_ENV=production
CMD ["node", "server.js"]

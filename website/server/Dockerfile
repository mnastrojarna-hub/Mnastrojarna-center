# Výpočetní server MCADu. Sestavení (složka website/): node scripts/cad-cli-build.mjs && node scripts/cad-server-build.mjs
#   docker build -t mcad-server -f server/Dockerfile server/dist
# Spuštění a nutné volby: server/README.md. Obraz neobsahuje žádný klíč ani adresu s přihlášením.
FROM node:22-bookworm-slim
ENV NODE_ENV=production MCAD_SERVER_HOST=0.0.0.0 MCAD_SERVER_PORT=8790 MCAD_SERVER_HOME=/data MCAD_SERVER_DATA=/data/data
RUN mkdir /data && chown node:node /data
COPY --chown=root:root . /opt/mcad-server
USER node
WORKDIR /data
VOLUME /data
EXPOSE 8790
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.MCAD_SERVER_PORT+'/healthz').then((r)=>process.exit(r.ok?0:1),()=>process.exit(1))"]
STOPSIGNAL SIGTERM
CMD ["node", "/opt/mcad-server/server.mjs"]

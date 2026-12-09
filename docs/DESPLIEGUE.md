# Despliegue en el VPS (opción A)

Arquitectura: **nginx compartido** sirve el sitio estático (`/var/www/polinizadores`) y reenvía `/api/` a un contenedor pequeño (Node 24, puerto local 4010, 256 MB). La base SQLite vive en un volumen de Docker, fuera de la carpeta pública. No toca BAGRIS ni agroiot.

## 1. DNS
En Hostinger crea un registro **A**: `polinizadores` → IP del VPS (subdominio `polinizadores.bagris.com.mx`).

## 2. Código y configuración
```bash
git clone <tu-repo> /opt/polinizadores && cd /opt/polinizadores
cp deploy/.env.example deploy/.env
openssl rand -base64 32          # pega el resultado en DATA_KEY de deploy/.env
nano deploy/.env                 # SMTP_PASS, BASE_URL
```
**Guarda `DATA_KEY` en tu gestor de contraseñas.** Sin ella no se pueden descifrar los correos de la base (ni siquiera de un respaldo).

## 3. nginx y certificado
```bash
sudo cp deploy/nginx-polinizadores.conf /etc/nginx/sites-available/polinizadores
# agrega UNA vez en el bloque http de /etc/nginx/nginx.conf:
#   limit_req_zone $binary_remote_addr zone=polinizadores_api:10m rate=10r/s;
# Antes del certificado, comenta temporalmente el bloque 443 (o usa certonly con webroot):
sudo certbot certonly --webroot -w /var/www/certbot -d polinizadores.bagris.com.mx
sudo ln -s /etc/nginx/sites-available/polinizadores /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```
Si tu nginx ya usa otra ruta para el desafío de certbot, ajusta `location /.well-known/`.

## 4. Levantar
```bash
sudo bash deploy/desplegar.sh
```
Actualizaciones futuras: `git pull && sudo bash deploy/desplegar.sh`.

## 5. Cargar a las personas e invitarlas (nadie queda publicado)
Desde tu computadora, con el xlsx (genera `data/private/personas_completo.json`):
```bash
python scripts/build_directory.py RUTA/Directorio_Redes.xlsx
```
Copia ese JSON al VPS **fuera del repositorio** (por ejemplo `scp` a `/root/personas.json`) y, en el VPS:
```bash
docker cp /root/personas.json polinizadores-api:/tmp/personas.json
docker exec polinizadores-api node scripts/importar.js /tmp/personas.json
docker exec polinizadores-api rm /tmp/personas.json && shred -u /root/personas.json
# Prueba con 5 personas y revisa que lleguen bien:
docker exec polinizadores-api node scripts/invitar.js --enviar --limite 5
# Después, al resto (1 correo cada 1.5 s):
docker exec polinizadores-api node scripts/invitar.js --enviar --solo-pendientes
```
El correo de invitación explica qué se publicará y el enlace personal vence a los 30 días; cualquiera puede pedir uno nuevo desde `perfil.html`. Quien no entre, **no se publica**.

> Con el SMTP de Hostinger conviene enviar por tandas (por ejemplo 50 al día) para no ser marcado como spam; usa `--limite 50 --solo-pendientes` cada día.

## 6. Respaldos
```bash
# cron diario (3:00)
0 3 * * * docker exec polinizadores-api node scripts/respaldo.js /datos/respaldos 14
```
Copia periódicamente `/datos/respaldos` (volumen `polinizadores-datos`) a tu disco externo. Un respaldo sin `DATA_KEY` no sirve.

## 7. Qué puedes configurar
- Municipios: `site/data/municipios.json` (INEGI; un punto por municipio). Se regenera con `scripts/build_municipios.py`.
- Contenido de "Aprende": `site/data/contenido.json`; fechas fijas del calendario: `site/data/eventos.json`.
- Moderación: para retirar a alguien, que use su enlace; o borra su fila en SQLite y vuelve a ejecutar el export (reinicia el contenedor).

## 8. Actividades, galería y enlaces (moderación)
Las personas integrantes publican desde `publicar.html` (con su enlace personal). Con `MODERACION=manual` (por defecto) todo queda *pendiente* hasta que lo apruebes; con `automatica` se publica al instante. Si defines `ADMIN_EMAIL` recibes un aviso por cada pendiente.

```bash
docker exec polinizadores-api node scripts/moderar.js listar
docker exec polinizadores-api node scripts/moderar.js aprobar evento ID      # o galeria / enlace
docker exec polinizadores-api node scripts/moderar.js rechazar galeria ID
docker exec polinizadores-api node scripts/moderar.js aprobar todo
```
Las imágenes se guardan en `/var/www/polinizadores/fotos/galeria/` (se vuelven a codificar a WebP y se les quitan los metadatos). Los enlaces solo se aceptan de dominios permitidos (YouTube, Vimeo, Facebook, Instagram, X, LinkedIn, TikTok, Threads, Bluesky) y se muestran como enlace saliente, sin incrustar contenido de terceros.

## Riesgos que quedan
- El correo/WhatsApp opt-in se publica en base64 (ofuscado, no cifrado).
- No hay verificación de que quien pide un enlace sea la persona: el enlace solo llega al correo registrado.
- El mapa carga teselas de OpenStreetMap (su servidor ve la IP del visitante).
- La API no se probó contra tu VPS real; revisa `docker logs polinizadores-api` tras el primer despliegue.

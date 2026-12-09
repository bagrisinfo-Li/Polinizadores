# Privacidad y protección de datos personales

> Borrador técnico. Antes de publicar datos reales, valida el aviso con el área jurídica de la institución responsable (en México aplica la LFPDPPP y, para entes públicos, la LGPDPPSO).

## Principios
1. **Consentimiento previo y expreso**: el directorio original se recabó para integrar las Redes por los Polinizadores de la ENCUSP, no necesariamente para su publicación abierta. Por ello **nadie se publica por defecto**.
2. **Minimización**: se publica solo nombre, institución, estados, temas, actividades y descripción profesional. Nunca domicilio, nunca coordenadas exactas.
3. **Contacto protegido**: correo y teléfono permanecen fuera del repositorio. El contacto se hace por formulario con reenvío; el correo/WhatsApp directo solo aparece si la persona lo autoriza.
4. **Control de la persona**: puede pedir acceso, rectificación, cancelación u oposición (ARCO) por la plantilla de issue o el correo del responsable.
5. **Transparencia**: la fórmula del índice es pública; no hay perfilamiento oculto.

## Autoservicio (API)
Cada persona recibe un enlace personal de un solo uso por persona (vence a 30 días) que abre una sesión de 2 horas en una cookie HttpOnly. Desde ahí decide qué se publica, sube su foto (se re-codifica y se eliminan metadatos/GPS) o elimina todo su perfil. Correo y teléfono se guardan cifrados con AES-256-GCM (clave `DATA_KEY`); los mensajes de contacto no se almacenan, solo un conteo diario para limitar abuso.

## Galería, actividades y enlaces
- Solo pueden publicar personas que autorizaron su perfil público. Cada imagen exige declarar autoría y consentimiento de quienes aparecen, y sin menores de edad.
- Las imágenes pasan por revisión (por defecto), se recodifican y pierden EXIF/GPS. Cada persona puede eliminar sus publicaciones; al borrar el perfil se borran también.
- Los enlaces no incrustan contenido de terceros (no hay rastreadores de video o redes sociales al abrir el sitio).
- Si alguien aparece en una imagen y pide retirarla, se elimina en cuanto lo solicite (ver plantilla de solicitud ARCO).

## Flujo manual de consentimiento (solo sin API)
1. Envía un correo (desde la cuenta oficial de la ENCUSP/institución) a cada persona con: qué se publicará, para qué, un enlace al aviso y un formulario con tres casillas: *publicar perfil*, *mostrar mi correo*, *mostrar mi WhatsApp*.
2. Registra las respuestas en `data/private/consentimientos.csv` (columnas `publicar_perfil`, `mostrar_correo`, `mostrar_whatsapp`, `fecha_consentimiento`, `evidencia`).
3. Ejecuta el script: solo se exportan perfiles con `publicar_perfil = si`.
4. Para retirar a alguien: cambia a `no`, regenera y haz commit del JSON.

## Riesgos que debes conocer
- **Un repositorio público conserva el historial.** Si un dato personal llega a hacer commit, borrarlo del último commit no basta; hay que reescribir el historial y rotar lo expuesto. El `.gitignore` bloquea `data/private/`, `*.xlsx` y `*.csv`.
- **Ofuscar no es cifrar.** El correo/WhatsApp opt-in va en base64 solo para frenar rastreadores simples; cualquiera con intención puede decodificarlo. Por eso es opt-in y no el modo por defecto.
- **Anti-spam**: el formulario incluye honeypot; en producción añade límite de envíos y verificación (Turnstile/hCaptcha) en el endpoint.
- **Calificaciones**: pueden dañar reputación. Se limitan a colaboraciones verificadas, con moderación y derecho de réplica (ver PUNTAJES.md).
- Sin analítica de terceros ni cookies; el mapa carga teselas de OpenStreetMap (su servidor ve la IP de quien visita).

## Contacto del responsable
Completar: nombre, institución, correo para derechos ARCO.

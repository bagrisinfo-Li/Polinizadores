# Puntajes y estrellas de colaboración

Hay dos señales separadas para no confundirlas:

## 1. Índice de colaboración (calculado, 0–5)
Se calcula solo con datos del propio perfil, con la fórmula de `scripts/build_directory.py`:

| Componente | Máximo |
|---|---|
| Participa en varias redes (1 a 3) | 1.0 |
| Diversidad de actividades (hasta 6) | 1.5 |
| Diversidad temática (hasta 4 temas) | 1.0 |
| Dispuesta/o a coordinar una red | 1.0 |
| Perfil descrito (más de 60 caracteres) | 0.5 |

Mide **apertura y amplitud para colaborar**, no calidad científica. No debe usarse para evaluar personas.

## 2. Calificación entre pares (opcional, requiere Supabase)
- Solo puede calificar quien **declaró una colaboración** y la otra parte la **confirmó** (tabla `colaboraciones`).
- Una calificación por colaboración; escala 1–5; comentario opcional moderado.
- La persona calificada puede responder y solicitar revisión.
- Se muestra el promedio solo con 3 o más calificaciones, para evitar sesgo y represalias.
- Esquema y políticas RLS en `supabase/schema.sql`.

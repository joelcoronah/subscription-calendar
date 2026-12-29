# Frontend

Calendario de suscripciones en Next.js (App Router, TypeScript, Tailwind CSS).

```bash
npm install
npm run dev        # http://localhost:3000
```

La API se busca en `NEXT_PUBLIC_API_URL` (por defecto `http://localhost:8000`). Para cambiarla,
copia `.env.example` a `.env.local`. El valor queda fijado al compilar.

## Modo demo

Si la API no responde en la primera carga, la interfaz usa datos de ejemplo en memoria y lo
indica con un aviso. También se puede activar a mano con «Ver datos de ejemplo». Si la API falla
a mitad de uso se muestra el error: no se cambia al demo, para no simular que se guardan cambios.

El backend debe permitir por CORS el origen del frontend; si no, el navegador lo trata igual que
un servidor apagado.

## Estructura

- `src/lib/api.ts`: cliente de los endpoints de `docs/SPEC.md`.
- `src/lib/demo.ts`: misma interfaz, en memoria.
- `src/lib/schedule.ts` y `money.ts`: proyección de cobros e importes, sin dependencias.
- `src/lib/services.ts`: icono de cada servicio a partir de su nombre (la API no guarda logo). Para
  añadir uno, pon el PNG de 96×96 en `public/services/` y su línea en la tabla.
- `src/app/globals.css`: colores, radios y sombras como tokens de Tailwind (`@theme`).
- `src/components/`: interfaz.

## Comprobaciones

`npm run build`, `npm run typecheck`, `npm run lint` y `npm test` (requiere Node 22.18 o posterior).

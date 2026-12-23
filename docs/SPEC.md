# Subscription Calendar — Especificación base

Calendario de suscripciones con recordatorios por correo y sincronización de cuentas.
Este documento fija el modelo de dominio, el contrato REST futuro y las reglas de
arquitectura. Es la referencia para las siguientes tareas (API, persistencia, frontend).

## 1. Modelo de dominio

### `Subscription`

| Campo                  | Tipo                                  | Reglas                                                        |
|------------------------|---------------------------------------|---------------------------------------------------------------|
| `id`                   | `UUID`                                | Asignado por la aplicación al crear.                          |
| `name`                 | `str`                                 | Obligatorio, no vacío.                                        |
| `amount`               | `Decimal`                             | `>= 0` (se permiten pruebas gratuitas). Nunca `float`.        |
| `currency`             | `str`                                 | Código ISO 4217 de 3 letras mayúsculas (`EUR`, `USD`, `MXN`). |
| `billing_cycle`        | `monthly` \| `yearly` \| `weekly`     |                                                               |
| `next_billing_date`    | `date`                                | Próximo cobro. Ancla de la proyección del calendario.         |
| `reminder_days_before` | `int`                                 | `>= 0`. `0` = avisar el mismo día del cobro. Por defecto `3`. |
| `category`             | `str \| None`                         | Libre (`streaming`, `software`, …).                           |
| `source`               | `manual` \| `gmail`                   | Origen del registro. Por defecto `manual`.                    |
| `active`               | `bool`                                | Las inactivas no generan recordatorios. Por defecto `true`.   |

### Reglas de calendario

- **Semanal:** +7 días.
- **Mensual:** mismo día del mes siguiente; si no existe, se usa el último día del mes
  (31-ene → 28-feb, o 29-feb en año bisiesto).
- **Anual:** misma fecha del año siguiente; 29-feb → 28-feb en años no bisiestos.
- Las fechas futuras se proyectan desde `next_billing_date` (cobro *n* = ancla + *n* ciclos),
  así un 31 recortado a 28-feb vuelve a ser 31-mar y no "deriva" al 28.
- **Recordatorio:** una suscripción activa tiene recordatorio hoy si hay un cobro proyectado
  exactamente en `hoy + reminder_days_before`.

## 2. API REST

Todos los cuerpos son JSON. Los importes viajan como string decimal (`"9.99"`) para no perder precisión.

| Método   | Ruta                                       | Descripción                                                                 |
|----------|--------------------------------------------|-----------------------------------------------------------------------------|
| `GET`    | `/subscriptions`                           | Lista suscripciones. Filtro opcional `?active=true`.                        |
| `POST`   | `/subscriptions`                           | Crea una suscripción (sin `id`; lo asigna el servidor). `201` + recurso.    |
| `PATCH`  | `/subscriptions/{id}`                      | Actualización parcial. `404` si no existe.                                  |
| `DELETE` | `/subscriptions/{id}`                      | Elimina. `204`; `404` si no existe.                                         |
| `GET`    | `/subscriptions/calendar?month=YYYY-MM`    | Cobros proyectados del mes agrupados por día, con total por moneda.         |
| `POST`   | `/reminders/run`                           | Ejecuta el envío de recordatorios del día. Devuelve enviados y fallidos.    |

Errores de validación del dominio → `422`. Los campos desconocidos (incluido `id` en `POST`/`PATCH`)
y los importes enviados como número JSON también son `422`.

- `GET /subscriptions?active=false` devuelve solo las inactivas; sin el parámetro, todas.
- `PATCH`: solo `category` admite `null`.
- El calendario solo incluye suscripciones activas:

```json
{
  "month": "2026-02",
  "days": [{"date": "2026-02-28", "charges": [{"subscription_id": "…", "name": "Netflix", "amount": "9.99", "currency": "EUR"}]}],
  "totals": {"EUR": "9.99"}
}
```

- `POST /reminders/run` → `{"date": "2026-01-12", "sent": [ids], "failed": [ids]}`.

Arranque local (desde `backend/`): `uv run uvicorn --app-dir src infrastructure.api.main:app --reload`.
La base de datos SQLite se toma de `SUBSCRIPTIONS_DB_PATH` (por defecto `subscriptions.db`). CORS
permite `http://localhost:3000`.

## 3. Arquitectura hexagonal

```
backend/src/
├── domain/          # Núcleo: entidades y reglas puras. Solo biblioteca estándar.
├── application/     # Casos de uso + puertos (typing.Protocol).
└── infrastructure/  # Adaptadores: api/ (FastAPI), db/ (SQLite), notifications/ (consola; SMTP y Gmail pendientes)
```

| Capa             | Contiene                                                    | Puede importar                       |
|------------------|-------------------------------------------------------------|--------------------------------------|
| `domain`         | `Subscription`, enums, `schedule` (funciones puras)         | Solo la biblioteca estándar          |
| `application`    | Puertos (`SubscriptionRepository`, `EmailNotifier`, `AccountSyncSource`) y casos de uso (`AddSubscription`, `ListSubscriptions`, `UpdateSubscription`, `DeleteSubscription`, `GetBillingCalendar`, `ProcessDueReminders`) | `domain`                             |
| `infrastructure` | Adaptadores que implementan los puertos y el punto de entrada HTTP | `application`, `domain`, librerías externas |

**Regla de dependencias:** las dependencias apuntan siempre hacia adentro
(`infrastructure → application → domain`). El dominio no conoce la aplicación, y ninguna de las
dos conoce frameworks, ORM ni servicios externos. Los casos de uso reciben los puertos por
inyección de dependencias en el constructor; el cableado concreto se hace en `infrastructure`.

Los tests unitarios usan *fakes* en memoria de los puertos, sin red ni base de datos.

## 4. Pendientes conocidos

- Idempotencia de `POST /reminders/run` (no enviar dos veces el mismo recordatorio si se ejecuta dos veces el mismo día).
- Avanzar y persistir `next_billing_date` cuando un cobro ya pasó.
- Sincronización con Gmail (`AccountSyncSource`) y envío real por SMTP (hoy `ConsoleEmailNotifier` solo imprime en consola).

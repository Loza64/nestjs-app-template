# NestJS App Template

> Backend modular para construir APIs seguras con NestJS, PostgreSQL y TypeORM.

Una base de proyecto pensada para equipos que necesitan arrancar rapido sin sacrificar estructura: autenticacion JWT, autorizacion por permisos, CRUD modular, subida de archivos a Cloudinary, validacion global, jobs programados, circuit breakers y seeders idempotentes al iniciar la aplicacion.

## Por que este template

- **Modular por dominio:** cada bounded context mantiene controladores, servicios, DTOs, entidades y seeders cerca de su responsabilidad.
- **Seguro por defecto:** `JwtAuthGuard` es global; las rutas publicas se declaran de forma explicita con `@Public()`.
- **Autorizacion extensible:** los permisos se expresan con `@PreAuthorized()` y se evaluan mediante `PermissionsGuard`.
- **Persistencia pragmatica:** TypeORM + PostgreSQL, entidades cargadas automaticamente y soft delete en la entidad base.
- **Resiliente a fallos externos:** las llamadas a servicios externos (Cloudinary, etc.) pasan por circuit breakers (`opossum`) con estado consultable en `/health/circuit-breakers`.
- **Jobs programados sin acoplarse a una libreria:** wrapper propio sobre `node-cron` (`Scheduler`/`CronJob`) para correr tareas periodicas de forma consistente.
- **Operable desde el primer arranque:** roles, permisos y usuario `SUPER_ADMIN` se inicializan de forma idempotente.
- **Listo para contenedores:** imagen multi-stage basada en Node 26 Alpine.

## Stack

| Capa | Tecnologia |
| --- | --- |
| Runtime | Node.js 26 LTS, TypeScript 6 |
| Framework | NestJS 12 |
| API | Express, OpenAPI + Scalar |
| Datos | PostgreSQL, TypeORM 0.3 |
| Seguridad | JWT, Passport, bcrypt |
| Archivos | Cloudinary, Multer |
| Resiliencia | opossum (circuit breaker) |
| Jobs programados | node-cron |
| Validacion | class-validator, class-transformer |
| Calidad | Jest, ESLint, Prettier |
| Package manager | pnpm |

## Requisitos

- Node.js 26 (LTS) o superior
- pnpm habilitado mediante Corepack
- PostgreSQL accesible desde la aplicacion
- Credenciales de Cloudinary si se utilizaran uploads

Instala pnpm si aun no lo tienes (Node 25+ ya no incluye corepack):

```bash
npm install -g pnpm
```

## Inicio local

1. Instala dependencias:

   ```bash
   pnpm install
   ```

2. Crea `.env` en la raiz. Como minimo:

   ```env
   NODE_ENV=develop
   PORT=3000

   DB_HOST=localhost
   DB_PORT=5432
   DB_USER=postgres
   DB_PASSWORD=change-me
   DB_NAME=nestjs

   JWT_SECRET=change-me-with-a-long-random-value

   CLOUDINARY_CLOUD_NAME=your-cloud-name
   CLOUDINARY_API_KEY=your-api-key
   CLOUDINARY_API_SECRET=your-api-secret

   SUPER_ADMIN_EMAIL=admin@example.com
   SUPER_ADMIN_PASSWORD=ChangeMe123
   SUPER_ADMIN_USERNAME=admin
   ```

   El circuit breaker y el job de limpieza de uploads huerfanos tienen defaults sensatos y no requieren variables extra para arrancar. Si queres ajustarlos, mira la tabla de [Configuracion](#configuracion).

3. Inicia el servidor en modo desarrollo:

   ```bash
   pnpm start:dev
   ```

La API queda disponible en `http://localhost:3000/api`.

Con `NODE_ENV=develop`, la documentacion de la API queda en `http://localhost:3000/scalar-api` (ver [Documentacion de la API](#documentacion-de-la-api)).

## Docker

El `docker-compose.yaml` levanta solamente la API y espera una red Docker externa llamada `postgres_network`.

```bash
docker network create postgres_network
docker compose up -d --build
```

El contenedor recibe las variables desde `.env`. Para usar PostgreSQL en otro contenedor, conectalo tambien a `postgres_network` y usa como `DB_HOST` el nombre del servicio, no `localhost`.

La imagen ejecuta esta secuencia durante el build:

```text
pnpm install --frozen-lockfile -> pnpm test:unit -> pnpm build -> pnpm prune --prod
```

## Configuracion

| Variable | Uso |
| --- | --- |
| `NODE_ENV` | `develop` habilita la documentacion en `/scalar-api`; `production` desactiva `synchronize`, activa SSL de PostgreSQL y exige `https://` en `CORS_ORIGINS`. |
| `PORT` | Puerto HTTP de la API. |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Conexion PostgreSQL. |
| `DB_POOL_MAX`, `DB_POOL_MIN` | Limites del pool de conexiones. |
| `DB_POOL_ACQUIRE_TIMEOUT`, `DB_POOL_IDLE_TIMEOUT` | Timeouts del pool en milisegundos. |
| `JWT_SECRET` | Secreto utilizado para firmar tokens. |
| `CORS_ORIGINS` | Origenes permitidos separados por comas (sin path, query ni credenciales). |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Conexion con Cloudinary. |
| `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`, `SUPER_ADMIN_USERNAME`, `SUPER_ADMIN_NAME`, `SUPER_ADMIN_SURNAME` | Cuenta super admin. Si falta o es invalida (contraseña de 8-72 con mayuscula, minuscula y numero), la API no arranca. |
| `CB_TIMEOUT_MS` | Timeout (ms) antes de que un circuit breaker de por fallida una llamada. Default `8000`. |
| `CB_ERROR_THRESHOLD_PERCENTAGE` | % de fallos que abre el circuito. Default `50`. |
| `CB_RESET_TIMEOUT_MS` | Tiempo (ms) que el circuito permanece abierto antes de pasar a half-open. Default `15000`. |
| `CB_VOLUME_THRESHOLD` | Minimo de llamadas en la ventana antes de evaluar el % de error. Default `5`. |
| `ORPHAN_UPLOADS_CLEANUP_CRON` | Expresion cron del job que borra uploads huerfanos. Default `*/10 * * * *` (cada 10 minutos). |
| `ORPHAN_UPLOADS_MIN_AGE_MINUTES` | Antiguedad minima (minutos) para considerar un upload huerfano. Default `30`. |

No guardes secretos reales en el repositorio. Usa un gestor de secretos en CI/CD y genera un `JWT_SECRET` aleatorio y largo para cada entorno.

## Inicializacion de datos

Los seeders se ejecutan durante `onApplicationBootstrap`:

1. `PermissionsSeeder` registra los permisos definidos en `src/common/constants/permissions.ts`.
2. `RolesSeeder` registra `SUPER_ADMIN`, `ADMIN` y `USER` mediante `upsert`. `USER` es el rol que recibe el registro público; nace solo con `uploads.create` para que el usuario pueda subir su foto de perfil.
3. `SuperAdminSeeder` espera a `RolesSeeder`, deja el rol `SUPER_ADMIN` activo y con todos los permisos, y busca la cuenta por `SUPER_ADMIN_EMAIL`. Si no existe la crea; si existe la reasigna al rol, la desbloquea, la restaura si estaba eliminada y sincroniza la contraseña con `SUPER_ADMIN_PASSWORD` (si cambia, cierra sus sesiones). Si el username ya lo usa otra cuenta, la API no arranca.

El proceso es idempotente. Si ya existe un super-admin, un usuario con el mismo email o username, o faltan las variables del super-admin, el seeder no sobrescribe datos existentes.

> En desarrollo no hace falta crear tablas ni correr migraciones: con `synchronize` TypeORM crea y actualiza el esquema al arrancar. En produccion `synchronize` esta desactivado; ahi el esquema se evoluciona con migraciones o scripts SQL revisados.

## Diagrama de base de datos

El siguiente diagrama resume las entidades TypeORM y sus relaciones:

```mermaid
erDiagram
    ROLES ||--o{ USERS : "role_id"
    UPLOADS |o--o{ USERS : "photo_id"
    USERS |o--o{ UPLOADS : "owner_id"
    ROLES ||--o{ ROLE_PERMISSIONS : "role_id"
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : "permission_id"
    USERS ||--o{ REFRESH_TOKENS : "user_id"

    ROLES {
        int id PK
        varchar name UK
        boolean active
        timestamptz createdAt
        timestamptz updatedAt
        timestamptz deletedAt
    }

    USERS {
        int id PK
        int photo_id FK
        int role_id FK
        varchar username UK
        varchar name
        varchar surname
        varchar email UK
        varchar password
        boolean blocked
        timestamptz createdAt
        timestamptz updatedAt
        timestamptz deletedAt
    }

    UPLOADS {
        int id PK
        int owner_id FK
        varchar publicId UK
        varchar url
        varchar secureUrl
        varchar resourceType
        varchar format
        varchar originalFilename
        int width
        int height
        bigint bytes
        varchar phash
        jsonb colors
        jsonb faces
        jsonb predominant
        jsonb eager
        text tags
        boolean placeholder
        varchar blurhash
        timestamptz createdAt
        timestamptz updatedAt
        timestamptz deletedAt
    }

    PERMISSIONS {
        int id PK
        varchar name UK
        varchar title
    }

    ROLE_PERMISSIONS {
        int role_id PK, FK
        int permission_id PK, FK
    }

    REFRESH_TOKENS {
        int id PK
        int user_id FK
        varchar token UK
        varchar familyId
        boolean used
        boolean revoked
        timestamptz expiresAt
        timestamptz createdAt
        timestamptz updatedAt
        timestamptz deletedAt
    }
```

## Reglas de negocio

Son las mismas reglas que aplica la plantilla .NET (`net-web-api`), con los mismos endpoints y mensajes.

### Autenticacion y cuentas

- El registro publico crea cuentas con el rol `USER` (unico permiso inicial: `uploads.create`, para su foto de perfil); no permite elegir otro rol.
- El usuario y el email se normalizan (sin espacios externos y en minusculas) y deben ser unicos. Se puede iniciar sesion con cualquiera de los dos.
- El usuario tiene entre 3 y 50 caracteres: letras, numeros, `_`, `.` y `-`. El email debe ser valido y de maximo 255 caracteres. Nombre y apellido son obligatorios, de maximo 100.
- Las contraseñas tienen entre 8 y 72 caracteres, con al menos una mayuscula, una minuscula y un numero.
- `PATCH /api/auth/profile/password` recibe `currentPassword`, `newPassword` y `confirmNewPassword`. La nueva debe ser distinta de la actual y al cambiarla se cierran todas las sesiones de la cuenta. El super admin no puede usarlo: su contraseña sale de `SUPER_ADMIN_PASSWORD`.
- En el perfil, el super admin puede cambiar su nombre, apellido y foto, pero no su usuario ni su email (salen de las variables de entorno).

### Roles y permisos

- El catalogo de permisos es el mismo que en .NET: `users.read`, `users.manage`, `roles.read`, `roles.manage`, `permissions.read`, `uploads.read`, `uploads.create` y `uploads.delete`. Se sincroniza al arrancar (nombre y titulo). Leer usa `*.read`; crear, editar, eliminar y restaurar usan `*.manage`; editar el titulo de un permiso usa `roles.manage`.
- `SUPER_ADMIN` es un rol reservado y protegido: tiene todos los permisos, no se puede modificar, eliminar ni asignar desde la API, y nadie puede crear otro rol con ese nombre.
- `ADMIN` y `USER` son roles base: no se pueden renombrar ni eliminar.
- Los demas roles se crean, activan/desactivan y reciben su lista completa de permisos con `PUT /api/roles/:id/permissions` (`{ "permissionIds": [1, 2] }`) o dentro de `PUT /api/roles/:id`.
- No se puede eliminar un rol que tenga usuarios asignados, ni restaurar uno cuyo nombre ya use otro rol activo.

### Administracion de usuarios

- Nadie puede bloquearse, eliminarse ni cambiarse su propio rol; si puede editar el resto de sus datos.
- El super admin no se puede bloquear, eliminar ni cambiar de rol, usuario o email.
- Bloquear o eliminar un usuario cierra todas sus sesiones (revoca sus refresh tokens).
- No se puede restaurar un usuario si otro activo ya usa su usuario o email.

### Respuestas y errores

- Los listados aceptan `page` (desde 1), `pageSize` (por defecto 30, maximo 1500), `search` (maximo 100 caracteres) y `sort` (`campo,asc` o `campo,desc`), y responden `{ data, pagination: { page, pageSize, pageCount, total } }`.
- Eliminar y restaurar usuarios o roles responde `204` sin cuerpo.
- Los errores de negocio se lanzan con `AppException`, igual que en .NET: `AppException.badRequest(...)`, `unauthorized()`, `forbidden(...)`, `notFound(...)`, `conflict(...)` y `serviceUnavailable(...)` (`src/common/exceptions/app.exception.ts`). Si se lanzan varias juntas en un `AggregateError`, `message` es la lista de mensajes (con status distintos responde `500`).
- Los errores responden `{ status, message }`. En los de validacion, `message` es un objeto por campo (`{ "email": "El email no es válido", "photo.id": "..." }`); los errores inesperados responden `Error interno` sin detalles.
- Iniciar sesion, refrescar o usar el token con una cuenta bloqueada o con el rol inactivo responde `403`; credenciales o refresh token invalidos responden `401`.

## Documentacion de la API

Con `NODE_ENV=develop`, la referencia interactiva de la API (Scalar, generada desde el OpenAPI de `@nestjs/swagger`) con todos los endpoints, esquemas, permisos y pruebas en vivo esta en:

- **http://localhost:3000/scalar-api**

Todas las rutas de la API usan el prefijo `/api` (por ejemplo `http://localhost:3000/api/auth/login`). Fuera de `develop` la documentacion no se expone.

## Archivos (uploads)

Los tipos MIME permitidos se centralizan en `src/common/constants/mime-types.ts`.

Los uploads funcionan como una **libreria de archivos reutilizable** (al estilo de la Media Library de Strapi): primero se sube el archivo a `POST /uploads`, que devuelve su `id`, y despues cualquier entidad lo referencia mandando solo ese id. **Un mismo archivo puede estar en varias entidades a la vez.**

- Cada upload guarda quien lo subio (`owner`).
- Un archivo esta **en uso** si alguna entidad lo referencia. `UploadService` lo detecta solo, leyendo de los metadatos de TypeORM todas las relaciones que apuntan a `Upload` (columnas FK y tablas intermedias). Un modulo nuevo queda cubierto con solo declarar la relacion.
- `DELETE /uploads/:id` responde `409` si el archivo esta en uso: primero hay que quitarlo de las entidades que lo usan.
- Un job periodico (`OrphanUploadsCleanupJob`) borra, via el circuit breaker de Cloudinary, los archivos que **ninguna entidad referencia** y tienen mas de `ORPHAN_UPLOADS_MIN_AGE_MINUTES` (el margen para subir el archivo y luego guardar la entidad). Ver [Jobs programados](#jobs-programados-node-cron).
- Reemplazar un archivo en una entidad (por ejemplo cambiar la foto de perfil) **no borra el anterior**, porque podria usarse en otro lado. Si queda sin uso, lo limpia el job.

**Placeholders para la carga de imagenes.** Cada imagen trae dos campos para mostrar una version borrosa mientras carga la real:

- `blurhash`: texto corto (unos 30 caracteres) calculado al subir la imagen con `sharp` + `blurhash` y guardado en la tabla. El front lo decodifica al instante, sin peticiones extra (`react-blurhash`, `angular-blurhash`, `blurhash`...). Si la imagen no se puede procesar (por ejemplo un SVG) queda en `null`.
- `placeholderUrl`: URL de Cloudinary de una version diminuta y desenfocada (`w_40,e_blur:1000,q_auto:low,f_auto`). No se guarda: se arma a partir de `secureUrl`, asi que funciona tambien con imagenes subidas antes. Sirve con un simple `<img>`.

Para videos y PDF ambos campos son `null`.

La foto de perfil es el primer uso: el usuario sube la imagen en `POST /uploads` y la asigna con `PUT /auth/profile/photo` enviando `{ "id": 5 }` (o junto al resto del perfil en `PATCH /auth/profile` como `{ "photo": { "id": 5 } }`). `DELETE /auth/profile/photo` la quita: la foto es opcional y queda en `null`, y el archivo sigue en la libreria hasta que el job de huerfanos lo limpie. En autoservicio solo puede usar imagenes que subio el mismo; desde la administracion de usuarios se puede usar cualquier imagen de la libreria. El rol `USER` nace con `uploads.create` para esto.

### Como usar archivos en un modulo nuevo (productos, expedientes, categorias...)

1. **Relacion en la entidad.** Una imagen: `@ManyToOne(() => Upload, { nullable: true, onDelete: 'SET NULL' })` con `@JoinColumn({ name: 'image_id' })` (usa `ManyToOne`, no `OneToOne`, para que el archivo se pueda compartir). Varias (galeria, adjuntos de un expediente): `@ManyToMany(() => Upload)` con `@JoinTable({ name: 'product_images' })`.
2. **El DTO recibe ids**, no archivos: `image?: IdDto` o `files?: IdDto[]`. El cliente sube primero a `POST /uploads` y luego crea o actualiza la entidad con los ids.
3. **Valida cada archivo con `resolve`** antes de guardar:

   ```ts
   product.image = await this.uploadService.resolve(dto.image.id, {
     resourceTypes: ['image'], // o ['raw'] para PDF, etc.
     ownerId: user.id,         // solo en flujos de autoservicio
   });
   product.files = await Promise.all(dto.files.map((f) => this.uploadService.resolve(f.id)));
   await this.repo.save(product);
   ```

   `resolve` valida que exista, el tipo y (si pasas `ownerId`) quien lo subio. No reserva el archivo: el mismo puede usarse en otras entidades.
4. **Al reemplazar o quitar un archivo** no lo borres a mano: si nadie mas lo usa, el job lo elimina.

## Arquitectura

```text
src/
├── common/          Contratos, decoradores, parsers, helpers e interceptores compartidos
├── filter/          Filtro global de errores (mismo formato que .NET)
├── integrations/    Adaptadores de infraestructura: crypto, Cloudinary, JWT y TypeORM
├── modules/         Dominios de negocio
│   ├── auth/
│   ├── health/      Endpoint de estado de los circuit breakers
│   ├── permission/
│   ├── refresh_token/
│   ├── role/
│   ├── upload/
│   │   └── jobs/    Jobs de node-cron propios del dominio (ej. limpieza de huerfanos)
│   └── user/
├── security/        Guards y estrategia JWT
├── shared/
│   ├── resilience/  CircuitBreakerFactory, CircuitBreakerRegistry y helpers de error de opossum
│   └── scheduler/   Wrapper propio sobre node-cron (Scheduler, CronJob, NodeCronScheduler)
├── app.module.ts    Composicion de la aplicacion
├── app.setup.ts     CORS, pipes, filtros y prefijo /api (compartido con los tests)
└── main.ts          Bootstrap HTTP y documentacion en /scalar-api
```

### Convenciones de seguridad

- Las contrasenas nunca se persisten en texto plano; `CryptoService` usa bcrypt.
- Los DTOs se validan mediante `ValidationPipe` global con `whitelist` y `forbidNonWhitelisted`.
- Las respuestas de usuario pasan por `UserMapper`, evitando exponer directamente el modelo de persistencia.
- La aplicacion rechaza origenes CORS que no esten en `CORS_ORIGINS`.
- Los endpoints son privados por defecto.

## Jobs programados (node-cron)

`src/shared/scheduler` define un wrapper propio sobre `node-cron` para no acoplar el resto de la app a su API directamente:

- **`scheduler.port.ts`** — contratos `CronJob` (lo que implementa cada job) y `Scheduler` (lo que expone el motor que los corre).
- **`node-cron.scheduler.ts`** (`NodeCronScheduler`) — implementa `Scheduler` usando `node-cron`. Los jobs se `register()`-an durante el `onModuleInit` de su modulo; `NodeCronScheduler` los crea y arranca a todos juntos en `onApplicationBootstrap`, cuando toda la app ya esta inicializada, y los detiene en `onModuleDestroy`.
- **`scheduler.module.ts`** (`SchedulerModule`) — modulo `@Global()` que provee `NodeCronScheduler` para toda la app.

El unico job existente hoy es `OrphanUploadsCleanupJob` (`src/modules/upload/jobs/orphan-uploads-cleanup.job.ts`).

### Como agregar un nuevo job

1. Crea la clase del job dentro de la carpeta `jobs/` de tu modulo, implementando `CronJob` y registrandose en `onModuleInit`:

   ```typescript
   // src/modules/<tu-modulo>/jobs/mi-job.job.ts
   import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
   import { ConfigService } from '@nestjs/config';
   import { NodeCronScheduler } from 'src/shared/scheduler/node-cron.scheduler';
   import { CronJob } from 'src/shared/scheduler/scheduler.port';

   @Injectable()
   export class MiJob implements CronJob, OnModuleInit {
     private readonly logger = new Logger(MiJob.name);

     readonly name = 'mi-job';
     readonly cronExpression: string;
     readonly preventOverlap = true; // default true; poné false si el job puede solaparse

     constructor(
       private readonly scheduler: NodeCronScheduler,
       config: ConfigService,
     ) {
       this.cronExpression = config.get<string>('MI_JOB_CRON') ?? '0 * * * *';
     }

     onModuleInit(): void {
       this.scheduler.register(this);
     }

     async run(): Promise<void> {
       // logica del job
       this.logger.log('mi-job ejecutado');
     }
   }
   ```

2. Registralo como `provider` en el modulo correspondiente:

   ```typescript
   @Module({
     providers: [MiJob /* ...otros providers */],
   })
   export class TuModulo {}
   ```

3. Si el job usa una expresion cron configurable, documenta la variable en la tabla de [Configuracion](#configuracion) (con su default) y agregala al `.env`.

Con esto alcanza: no hace falta tocar `NodeCronScheduler` ni `SchedulerModule`. El wrapper se encarga de validar la expresion cron, arrancar el job en el momento correcto y evitar corridas solapadas si `preventOverlap` es `true`.

## Circuit breakers

`src/shared/resilience` centraliza el patron circuit breaker (via `opossum`) para llamadas a servicios externos:

- **`circuit-breaker.factory.ts`** (`CircuitBreakerFactory`) — crea breakers con los defaults de `CB_*` (o los que le pases), les conecta logging de eventos (`open`, `halfOpen`, `close`, `timeout`, `reject`, `failure`) y los registra automaticamente en el `CircuitBreakerRegistry`.
- **`circuit-breaker.registry.ts`** (`CircuitBreakerRegistry`) — singleton global (via `ResilienceModule`, `@Global()`) que mantiene todos los breakers del proceso; lo consume `GET /health/circuit-breakers`.
- **`circuit-breaker.errors.ts`** — helpers (`isCircuitBreakerFailure`, `isCircuitOpenError`, `isCircuitTimeoutError`) para distinguir un corte de circuito de un error de negocio real.

`CloudinaryService` (`src/integrations/cloudinary/cloudinary.service.ts`) es el ejemplo de referencia: envuelve cada metodo del SDK de Cloudinary en su propio breaker.

### Como agregar un nuevo circuit breaker

1. En el servicio que llama al recurso externo, crea un breaker por cada operacion (no compartas un breaker entre operaciones con perfiles de fallo distintos):

   ```typescript
   @Injectable()
   export class MiServicioExternoService {
     private readonly logger = new Logger(MiServicioExternoService.name);
     private readonly llamarBreaker: CircuitBreaker<[MiInput], MiOutput>;

     constructor(
       private readonly cliente: SdkDelServicio,
       breakerFactory: CircuitBreakerFactory,
     ) {
       this.llamarBreaker = breakerFactory.create(
         (input: MiInput) => this.cliente.algo(input),
         { name: 'mi-servicio.algo', errorFilter: isClientError },
       );
     }

     async algo(input: MiInput): Promise<MiOutput> {
       return this.fire(() => this.llamarBreaker.fire(input), this.llamarBreaker.name);
     }

     private async fire<T>(action: () => Promise<T>, breakerName: string): Promise<T> {
       try {
         return await action();
       } catch (err) {
         if (isCircuitBreakerFailure(err)) {
           throw new ServiceUnavailableException('Servicio no disponible, intenta de nuevo.');
         }
         throw err;
       }
     }
   }
   ```

   - `name` es obligatorio y debe ser unico: es la clave con la que aparece en `/health/circuit-breakers` y en los logs.
   - `errorFilter` es opcional: usalo para que errores de cliente (4xx, validaciones) no cuenten como fallas del circuito. Un error que no pasa el filtro no abre el circuito, pero igual se re-lanza.
   - No necesitas registrar nada manualmente: `breakerFactory.create(...)` ya inscribe el breaker en `CircuitBreakerRegistry`.

2. Si tu llamada necesita timeouts o umbrales distintos a los defaults globales, pasalos explicitos en el tercer argumento de `create(...)` (se mergean sobre los `CB_*` del `.env`):

   ```typescript
   breakerFactory.create(action, {
     name: 'mi-servicio.algo',
     timeout: 3000,
     errorThresholdPercentage: 30,
   });
   ```

3. Repeti el patron `fire()` (o reutiliza uno equivalente) para traducir un corte de circuito en una respuesta HTTP entendible, en vez de dejar pasar el error crudo de `opossum`.

## Scripts

| Comando | Proposito |
| --- | --- |
| `pnpm start:dev` | Desarrollo con watch mode |
| `pnpm start` | Arranque normal |
| `pnpm start:prod` | Ejecuta `dist/main` |
| `pnpm build` | Compila a `dist/` |
| `pnpm test` | Ejecuta toda la suite (unitarios + integracion) |
| `pnpm test:unit` | Solo tests unitarios |
| `pnpm test:integration` | Solo tests de integracion (requiere Docker o `TEST_DATABASE_URL`) |
| `pnpm test:watch` | Tests unitarios en modo watch |
| `pnpm test:cov` | Suite completa con cobertura |
| `pnpm lint` | Comprueba ESLint |
| `pnpm lint:fix` | Corrige problemas automaticos de ESLint |
| `pnpm format` | Formatea codigo fuente y tests |

Antes de abrir un pull request:

```bash
pnpm lint
pnpm test
pnpm build
```

## Pruebas

La suite sigue la piramide de pruebas: muchos tests unitarios rapidos en la base y menos tests de integracion, mas lentos, que prueban la aplicacion completa de punta a punta.

| Capa | Donde | Que prueba | Dependencias |
| --- | --- | --- | --- |
| Unitarias | `src/**/*.spec.ts`, junto al codigo | Servicios, guards, estrategia JWT, filtros de errores, interceptores, mappers, validacion de DTOs, circuit breakers, scheduler, jobs y seeders, con sus dependencias simuladas | Ninguna |
| Integracion | `test/integration/*.int-spec.ts` | Flujos HTTP reales: autenticacion y sesiones, seguridad (roles, permisos, rate limit, bloqueo), administracion de roles/usuarios/permisos, archivos, fotos de perfil y limpieza de huerfanos | PostgreSQL real |

Los paquetes de NestJS 12 se publican solo como ESM y Jest carga los tests como CommonJS. Por eso ambos proyectos de Jest pasan esos paquetes por `test/support/esm-transformer.cjs` (babel-jest), que los convierte a CommonJS y resuelve `import.meta` e `import()`. No hace falta ningun flag de Node.

### Como funcionan los tests de integracion

- `test/support/global-setup.ts` levanta **un PostgreSQL real** para toda la corrida con [Testcontainers](https://testcontainers.com/) (necesita Docker en marcha) y lo destruye al terminar.
- Si defines `TEST_DATABASE_URL` (por ejemplo `postgres://postgres:postgres@localhost:5432/postgres`), usa ese servidor y no levanta ningun contenedor. Sirve para CI con un service container o para usar tu Postgres local.
- `createTestApp()` (`test/support/test-app.ts`) crea **una base nueva por test**, levanta `AppModule` con la misma configuracion HTTP que `main.ts` (`src/app.setup.ts`: prefijo `/api`, CORS, validacion y filtros) y la borra al terminar. Los tests no comparten datos y pueden correr en paralelo.
- Solo se reemplaza el SDK de Cloudinary por un fake (`test/support/fake-cloudinary.service.ts`): no sale a internet, pero el `CloudinaryService` real, con sus circuit breakers, sigue en medio.
- Las semillas corren igual que en produccion: cada test arranca con los permisos, los roles `SUPER_ADMIN`, `ADMIN` y `USER` y el super admin de `test/support/test-app.ts`.

```bash
pnpm test:unit                      # rapido, sin dependencias
pnpm test:integration               # con Docker
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres pnpm test:integration
pnpm test -- --selectProjects unit -t "RefreshTokenService"   # filtrar por nombre
pnpm test:cov                       # cobertura en coverage/
```

### Como agregar tests

- **Unitario:** crea `algo.spec.ts` junto al archivo que pruebas. Instancia la clase con sus dependencias simuladas (`jest.fn()`); no levantes la base ni la app.
- **Integracion:** crea `test/integration/<area>.int-spec.ts`, levanta la app con `createTestApp()` en `beforeEach`, cierra con `t.close()` en `afterEach` y usa los helpers de `test/support/api.ts` (`signup`, `loginAsSuperAdmin`, `uploadFile`, `bearer`...).

## Produccion

- Define `NODE_ENV=production`.
- No uses `synchronize` para cambios de esquema.
- Protege `.env` y las credenciales de Cloudinary, PostgreSQL y JWT.
- Configura `CORS_ORIGINS` con dominios concretos, nunca con origenes innecesarios.
- Ejecuta la imagen multi-stage generada por el `Dockerfile` con un usuario no root.
- Revisa logs de arranque para confirmar que la conexion a PostgreSQL y los seeders finalizaron correctamente.
- Revisa `/health/circuit-breakers` para confirmar que ningun breaker quedo `open` tras el arranque.
- Si actualizas una base existente, agrega la columna del dueno de los uploads y quita la restriccion unica de la foto de perfil antes de levantar la nueva version:

  ```sql
  ALTER TABLE uploads ADD COLUMN IF NOT EXISTS owner_id integer REFERENCES users(id) ON DELETE SET NULL;
  ALTER TABLE uploads ADD COLUMN IF NOT EXISTS blurhash varchar(64);
  -- La foto de perfil paso de 1 a 1 a muchos a uno: quita la restriccion unica de users.photo_id
  -- (en la base de desarrollo la quita synchronize). Busca su nombre con:
  -- SELECT conname FROM pg_constraint WHERE conrelid = 'users'::regclass AND contype = 'u';
  -- ALTER TABLE users DROP CONSTRAINT "<nombre>";
  ```

## Licencia

El proyecto se distribuye bajo la licencia indicada en [LICENSE.md](LICENSE.md).

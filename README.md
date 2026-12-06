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
| API | Express, Swagger |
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

Habilita pnpm si tu instalacion aun no lo tiene:

```bash
corepack enable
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
   SUPER_ADMIN_PASSWORD=change-me
   SUPER_ADMIN_USERNAME=admin
   ```

   El circuit breaker y el job de limpieza de uploads huerfanos tienen defaults sensatos y no requieren variables extra para arrancar. Si queres ajustarlos, mira la tabla de [Configuracion](#configuracion).

3. Inicia el servidor en modo desarrollo:

   ```bash
   pnpm start:dev
   ```

La API queda disponible en `http://localhost:3000/api`.

Cuando `NODE_ENV=develop`, la documentación de la API (Scalar, generada desde el OpenAPI de `@nestjs/swagger`) se publica en `http://localhost:3000/docs`.

## Docker

El `docker-compose.yaml` levanta solamente la API y espera una red Docker externa llamada `postgres_network`.

```bash
docker network create postgres_network
docker compose up -d --build
```

El contenedor recibe las variables desde `.env`. Para usar PostgreSQL en otro contenedor, conectalo tambien a `postgres_network` y usa como `DB_HOST` el nombre del servicio, no `localhost`.

La imagen ejecuta esta secuencia durante el build:

```text
pnpm install --frozen-lockfile -> pnpm test -> pnpm build -> pnpm prune --prod
```

## Configuracion

| Variable | Uso |
| --- | --- |
| `NODE_ENV` | `develop` habilita Swagger; `production` desactiva `synchronize`, activa SSL de PostgreSQL y exige `https://` en `CORS_ORIGINS`. |
| `PORT` | Puerto HTTP de la API. |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Conexion PostgreSQL. |
| `DB_POOL_MAX`, `DB_POOL_MIN` | Limites del pool de conexiones. |
| `DB_POOL_ACQUIRE_TIMEOUT`, `DB_POOL_IDLE_TIMEOUT` | Timeouts del pool en milisegundos. |
| `JWT_SECRET` | Secreto utilizado para firmar tokens. |
| `CORS_ORIGINS` | Origenes permitidos separados por comas (sin path, query ni credenciales). |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Conexion con Cloudinary. |
| `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`, `SUPER_ADMIN_USERNAME` | Credenciales del usuario inicial. |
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
2. `RolesSeeder` registra `SUPER_ADMIN` y `ADMIN` mediante `upsert`.
3. `SuperAdminSeeder` espera explicitamente a `RolesSeeder`, verifica si ya existe un usuario con rol `SUPER_ADMIN` y, si no existe, crea el usuario configurado en `.env` con la contrasena hasheada mediante bcrypt.

El proceso es idempotente. Si ya existe un super-admin, un usuario con el mismo email o username, o faltan las variables del super-admin, el seeder no sobrescribe datos existentes.

> En produccion `synchronize` esta desactivado. Usa migraciones gestionadas para evolucionar el esquema.

## Diagrama de base de datos

El siguiente diagrama resume las entidades TypeORM y sus relaciones:

```mermaid
erDiagram
    ROLES ||--o{ USERS : "role_id"
    UPLOADS o|--o| USERS : "photo_id"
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
        int photo_id FK, UK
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

## API principal

Todas las rutas usan el prefijo `/api`.

### Auth

| Metodo | Ruta | Acceso |
| --- | --- | --- |
| `POST` | `/auth/login` | Publico |
| `POST` | `/auth/signup` | Publico |
| `POST` | `/auth/refresh` | Publico |
| `POST` | `/auth/logout` | Publico |
| `GET` | `/auth/profile` | JWT |
| `PATCH` | `/auth/profile` | JWT |
| `PATCH` | `/auth/profile/password` | JWT |

### Usuarios

| Metodo | Ruta | Acceso |
| --- | --- | --- |
| `GET` | `/users` | Permiso de lectura |
| `GET` | `/users/:id` | Permiso de lectura |
| `POST` | `/users` | Permiso de creacion |
| `PUT` | `/users/:id` | Permiso de actualizacion |
| `DELETE` | `/users/:id` | Permiso de eliminacion |
| `PATCH` | `/users/:id/restore` | Permiso de restauracion |

La lista de usuarios soporta paginacion, busqueda, ordenamiento, filtro por rol, estado bloqueado y registros eliminados.

### Roles y permisos

Los modulos `RoleModule` y `PermissionModule` gestionan el catalogo de roles y permisos. Un usuario `SUPER_ADMIN` supera la comprobacion de permisos; los demas usuarios necesitan que su rol tenga el permiso requerido.

### Uploads

| Metodo | Ruta | Descripcion |
| --- | --- | --- |
| `POST` | `/uploads` | Sube un archivo |
| `POST` | `/uploads/many` | Sube varios archivos |
| `GET` | `/uploads` | Lista archivos con paginacion |
| `GET` | `/uploads/:id` | Consulta metadata |
| `DELETE` | `/uploads/:id` | Elimina archivo y metadata |

Los tipos MIME permitidos se centralizan en `src/common/constants/mime-types.ts`.

Un job periodico (`OrphanUploadsCleanupJob`) borra en batch, via el circuit breaker de Cloudinary, los uploads que nunca quedaron asociados a un usuario. Ver [Jobs programados](#jobs-programados-node-cron).

### Salud / observabilidad

| Metodo | Ruta | Descripcion |
| --- | --- | --- |
| `GET` | `/health/circuit-breakers` | Estado (`closed`/`open`/`halfOpen`) y estadisticas de cada circuit breaker registrado. Publico. |

## Arquitectura

```text
src/
├── common/          Contratos, decoradores, parsers, helpers e interceptores compartidos
├── filter/          Filtros globales para errores HTTP y TypeORM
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
└── main.ts          Bootstrap HTTP, CORS, pipes, filtros y Swagger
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
| `pnpm test` | Ejecuta tests unitarios |
| `pnpm test:watch` | Tests en modo watch |
| `pnpm test:cov` | Tests con cobertura |
| `pnpm test:e2e` | Tests end-to-end |
| `pnpm lint` | Comprueba ESLint |
| `pnpm lint:fix` | Corrige problemas automaticos de ESLint |
| `pnpm format` | Formatea codigo fuente y tests |

Antes de abrir un pull request:

```bash
pnpm lint
pnpm test -- --runInBand
pnpm build
```

## Produccion

- Define `NODE_ENV=production`.
- No uses `synchronize` para cambios de esquema.
- Protege `.env` y las credenciales de Cloudinary, PostgreSQL y JWT.
- Configura `CORS_ORIGINS` con dominios concretos, nunca con origenes innecesarios.
- Ejecuta la imagen multi-stage generada por el `Dockerfile` con un usuario no root.
- Revisa logs de arranque para confirmar que la conexion a PostgreSQL y los seeders finalizaron correctamente.
- Revisa `/health/circuit-breakers` para confirmar que ningun breaker quedo `open` tras el arranque.

## Licencia

El proyecto se distribuye bajo la licencia indicada en [LICENSE.md](LICENSE.md).

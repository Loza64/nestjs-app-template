import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { apiReference } from '@scalar/nestjs-api-reference';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  configureApp(app);

  if (configService.get<string>('NODE_ENV') === 'develop') {
    const config = new DocumentBuilder()
      .setTitle('nest-app-template')
      .setDescription('Documentación de la API')
      .setVersion('1.0')
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, config);
    app.use(
      '/scalar-api',
      apiReference({
        content: document,
        pageTitle: 'nest-app-template | API Reference',
        darkMode: true,
      }),
    );
  }

  const port = configService.get<number>('PORT') || 3000;
  await app.listen(port);
}
void bootstrap();

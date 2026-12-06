import { Module } from '@nestjs/common';
import { UploadInterceptor } from './upload.interceptor';

@Module({
  providers: [UploadInterceptor],
  exports: [UploadInterceptor],
})
export class UploadInterceptorModule {}

import {
  Controller,
  Post,
  UploadedFile,
  UseInterceptors,
  Get,
  Query,
  Param,
  Delete,
  UploadedFiles,
  Body,
  HttpStatus,
  HttpCode,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { UploadService } from '../service/upload.service';
import { UploadInterceptor } from 'src/common/interceptors/upload/upload.interceptor';
import { CreateUploadDto } from '../domain/dto/create.dto';
import { UploadMapper } from '../domain/mappers/upload.mapper';
import { UploadResponseDto } from '../domain/dto/response.dto';
import { PreAuthorized } from 'src/common/decorators/pre-authorized';
import { PERMISSIONS } from 'src/common/constants/permissions';
import { Profile } from 'src/common/decorators/profile';
import { User } from 'src/modules/user/domain/entity/user.entity';
import { PaginationQuery } from 'src/common/dto/pagination-query.dto';

@Controller('uploads')
export class UploadController {
  constructor(private readonly uploadService: UploadService) {}

  @Post()
  @PreAuthorized(PERMISSIONS.UPLOADS_CREATE)
  @UseInterceptors(
    FileInterceptor('file', { storage: memoryStorage() }),
    UploadInterceptor,
  )
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Body() body: CreateUploadDto,
    @Profile() user: User,
  ): Promise<UploadResponseDto> {
    const upload = await this.uploadService.uploadFile(
      file,
      body.tags,
      user.id,
    );
    return UploadMapper.toResponse(upload);
  }

  @Post('/many')
  @PreAuthorized(PERMISSIONS.UPLOADS_CREATE)
  @UseInterceptors(
    FilesInterceptor('files', 10, { storage: memoryStorage() }),
    UploadInterceptor,
  )
  async uploadManyFile(
    @UploadedFiles() files: Express.Multer.File[],
    @Body() body: CreateUploadDto,
    @Profile() user: User,
  ): Promise<UploadResponseDto[]> {
    const uploads = await this.uploadService.uploadManyFiles(
      files,
      body.tags,
      user.id,
    );
    return UploadMapper.toResponseList(uploads);
  }

  @Delete(':id')
  @PreAuthorized(PERMISSIONS.UPLOADS_DELETE)
  @HttpCode(HttpStatus.OK)
  async deleteFile(@Param('id') id: number): Promise<UploadResponseDto> {
    const upload = await this.uploadService.deleteFile(id);
    return UploadMapper.toResponse(upload);
  }

  @Get(':id')
  @PreAuthorized(PERMISSIONS.UPLOADS_READ)
  @HttpCode(HttpStatus.OK)
  async findById(@Param('id') id: number): Promise<UploadResponseDto> {
    const upload = await this.uploadService.findById(id);
    return UploadMapper.toResponse(upload);
  }

  @Get()
  @PreAuthorized(PERMISSIONS.UPLOADS_READ)
  @HttpCode(HttpStatus.OK)
  async findAll(@Query() query: PaginationQuery) {
    const result = await this.uploadService.findBy({
      page: query.page,
      size: query.pageSize,
    });
    return UploadMapper.toPaginatedResponse(result);
  }
}

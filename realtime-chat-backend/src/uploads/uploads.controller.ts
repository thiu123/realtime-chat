import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';

import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  Controller,
  ExceptionFilter,
  Get,
  NotFoundException,
  Param,
  PayloadTooLargeException,
  Post,
  Query,
  Res,
  UploadedFile,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { diskStorage } from 'multer';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  ALLOWED_EXTENSIONS,
  MAX_UPLOAD_BYTES,
  STORED_FILENAME_PATTERN,
  UPLOAD_URL_PREFIX,
  getExtension,
  getUploadDir,
  isImageExtension,
} from './uploads.constants';

/** Multer báo "File too large" bằng tiếng Anh; đổi sang thông báo tiếng Việt cho người dùng. */
@Catch(PayloadTooLargeException)
class FileTooLargeFilter implements ExceptionFilter {
  catch(exception: PayloadTooLargeException, host: ArgumentsHost) {
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(exception.getStatus())
      .json({
        statusCode: 413,
        message: `Tệp quá lớn (tối đa ${MAX_UPLOAD_BYTES / 1024 / 1024} MB)`,
        error: 'Payload Too Large',
      });
  }
}

/**
 * Tên tệp để gợi ý cho trình duyệt khi tải về. Bỏ ký tự điều khiển và dấu gạch chéo
 * để không chèn thêm header hay đường dẫn lạ vào Content-Disposition.
 */
function sanitizeDownloadName(name: string) {
  const cleaned = Array.from(name)
    .filter((char) => {
      const code = char.charCodeAt(0);
      // Bỏ ký tự điều khiển (mã 0-31 và 127), dấu gạch chéo xuôi/ngược và dấu nháy kép.
      return code > 0x1f && code !== 0x7f && !'/\\"'.includes(char);
    })
    .join('')
    .trim()
    .slice(0, 200);

  return cleaned || 'download';
}

@Controller('uploads')
export class UploadsController {
  /**
   * POST /api/uploads - multipart/form-data, field `file`.
   * Cần đăng nhập. Trả về đường dẫn để client gắn vào tin nhắn (imageUrl / fileUrl).
   */
  @UseGuards(JwtAuthGuard)
  @UseFilters(FileTooLargeFilter)
  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
      storage: diskStorage({
        destination: (_req, _file, callback) => {
          const dir = getUploadDir();
          // Lần upload đầu tiên thư mục chưa có thì tạo.
          mkdirSync(dir, { recursive: true });
          callback(null, dir);
        },
        // Tên trên đĩa là uuid ngẫu nhiên: không đoán được, không trùng, không dính ký tự lạ
        // của tên gốc (đường dẫn `../`, tiếng Việt, khoảng trắng...).
        filename: (_req, file, callback) => {
          callback(null, `${randomUUID()}.${getExtension(file.originalname)}`);
        },
      }),
      fileFilter: (_req, file, callback) => {
        if (!ALLOWED_EXTENSIONS.includes(getExtension(file.originalname))) {
          callback(
            new BadRequestException(
              `Chỉ nhận các tệp: ${ALLOWED_EXTENSIONS.join(', ')}`,
            ),
            false,
          );

          return;
        }

        callback(null, true);
      },
    }),
  )
  upload(@UploadedFile() file: Express.Multer.File | undefined) {
    if (!file) {
      throw new BadRequestException('Chưa chọn tệp để tải lên');
    }

    const extension = getExtension(file.filename);

    return {
      url: `${UPLOAD_URL_PREFIX}${file.filename}`,
      // Multer đọc tên gốc theo latin1 nên tiếng Việt bị méo; đổi lại sang UTF-8.
      name: Buffer.from(file.originalname, 'latin1').toString('utf8'),
      size: file.size,
      mimeType: file.mimetype,
      isImage: isImageExtension(extension),
    };
  }

  /**
   * GET /api/uploads/:filename?name=<tên gợi ý khi tải về>
   *
   * KHÔNG cần token: thẻ <img> và liên kết tải không gửi được header Authorization.
   * Bù lại, tên tệp là uuid ngẫu nhiên (122 bit) nên chỉ ai đã nhận được tin nhắn
   * chứa đường dẫn mới biết. Đây là cách "liên kết bí mật" - ai có liên kết là xem được.
   * Muốn chặt hơn thì phải chuyển sang liên kết có chữ ký hết hạn.
   */
  @Get(':filename')
  download(
    @Param('filename') filename: string,
    @Query('name') name: string | undefined,
    @Res() res: Response,
  ) {
    // Chỉ chấp nhận đúng dạng `<uuid>.<đuôi>`; chặn `../` và tên tuỳ ý trước khi đọc đĩa.
    if (!STORED_FILENAME_PATTERN.test(filename)) {
      throw new NotFoundException('Không tìm thấy tệp');
    }

    const isImage = isImageExtension(getExtension(filename));

    // nosniff: trình duyệt không được tự đoán lại loại tệp.
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // Tệp được mở trực tiếp thì coi như trang trống, không chạy được gì.
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    // Ảnh hiển thị luôn; còn lại buộc tải về thay vì mở trong trình duyệt.
    if (isImage) {
      res.setHeader('Content-Disposition', 'inline');
    } else {
      const downloadName = sanitizeDownloadName(
        typeof name === 'string' && name ? name : filename,
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename*=UTF-8''${encodeURIComponent(downloadName)}`,
      );
    }
    // Tệp không bao giờ đổi nội dung (tên là uuid) nên cho trình duyệt giữ lại lâu.
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
    // Tệp để trên đĩa riêng của server nên trình duyệt ở domain frontend cần được phép nhúng.
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

    res.sendFile(filename, { root: getUploadDir() }, (error) => {
      if (error && !res.headersSent) {
        res.status(404).json({
          statusCode: 404,
          message: 'Không tìm thấy tệp',
          error: 'Not Found',
        });
      }
    });
  }
}

import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateChannelDto {
  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'Tên channel không được để trống' })
  @MaxLength(80, { message: 'Tên channel tối đa 80 ký tự' })
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(250, { message: 'Mô tả tối đa 250 ký tự' })
  description?: string;
}

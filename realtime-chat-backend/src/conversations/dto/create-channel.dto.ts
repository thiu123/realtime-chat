import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateChannelDto {
  @IsString({ message: 'Tên channel không hợp lệ' })
  @MinLength(1, { message: 'Tên channel không được để trống' })
  @MaxLength(80, { message: 'Tên channel tối đa 80 ký tự' })
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(250, { message: 'Mô tả tối đa 250 ký tự' })
  description?: string;

  @IsOptional()
  @IsBoolean()
  isPrivate?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true, message: 'memberIds không hợp lệ' })
  memberIds?: string[];
}

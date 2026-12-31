import { Type } from 'class-transformer';
import { IsDate, IsOptional } from 'class-validator';

export class FindThreadsQueryDto {
  @IsOptional()
  @Type(() => Date)
  @IsDate({ message: 'before không hợp lệ' })
  before?: Date;
}

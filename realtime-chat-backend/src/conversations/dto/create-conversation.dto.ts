import { IsUUID } from 'class-validator';

export class CreateConversationDto {
  @IsUUID('all', { message: 'participantId không hợp lệ' })
  participantId: string;
}

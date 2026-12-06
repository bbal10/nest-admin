import { Inject, Injectable } from '@nestjs/common';
import {
  Admin,
  AdminAction,
  AdminDisplay,
  BaseAdmin,
  ui,
} from '@nestadmin/core';
import { User } from '../entities';

@Injectable()
export class MailService {
  readonly sentTo: string[] = [];

  async sendBulkVerification(emails: string[]): Promise<void> {
    this.sentTo.push(...emails);
  }
}

@Admin(User)
@Injectable()
export class UserAdmin extends BaseAdmin<User> {
  constructor(@Inject(MailService) private readonly mailService: MailService) {
    super();
  }

  override group = 'User Management';
  override listDisplay = ['id', 'email', 'name', 'statusBadge'];

  override beforeCreate(payload: Partial<User>): Partial<User> {
    return {
      ...payload,
      email: payload.email ? payload.email.trim().toLowerCase() : payload.email,
    };
  }

  @AdminDisplay({ label: 'Status' })
  statusBadge(user: User) {
    return user.isActive
      ? ui.badge('Active', 'success')
      : ui.badge('Suspended', 'danger');
  }

  @AdminAction({ label: 'Resend Verification', confirm: true })
  async resendVerification(selectedUsers: User[]) {
    const emails = selectedUsers.map((u) => u.email);
    await this.mailService.sendBulkVerification(emails);
    return {
      message: `Sent verification to ${emails.length} user(s).`,
      variant: 'success' as const,
    };
  }
}

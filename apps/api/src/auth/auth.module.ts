import { Module } from '@nestjs/common';
import { AuthCleanupService } from './auth-cleanup.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { LoginThrottleService } from './login-throttle.service';

@Module({
  controllers: [AuthController],
  providers: [AuthService, AuthCleanupService, LoginThrottleService],
  exports: [AuthService, LoginThrottleService],
})
export class AuthModule {}

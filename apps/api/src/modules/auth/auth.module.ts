import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { SessionsModule } from '../sessions/sessions.module';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtTokenService } from './jwt-token.service';
import { PasswordService } from './password.service';

@Module({
  imports: [JwtModule.register({}), UsersModule, SessionsModule],
  controllers: [AuthController],
  providers: [AuthService, PasswordService, JwtTokenService],
  exports: [AuthService, PasswordService, JwtTokenService],
})
export class AuthModule {}

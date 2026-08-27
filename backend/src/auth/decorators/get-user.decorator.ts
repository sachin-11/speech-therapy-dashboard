import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { JwtPayload } from '../types/jwt-payload.type';

export const GetUser = createParamDecorator((data: keyof JwtPayload | undefined, ctx: ExecutionContext) => {
  const user = ctx.switchToHttp().getRequest<{ user: JwtPayload }>().user;
  return data ? user[data] : user;
});
